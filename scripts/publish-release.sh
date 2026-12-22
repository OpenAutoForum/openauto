#!/usr/bin/env bash
# Publish selected packages in dependency order. Never retry a registry write blindly.
set -euo pipefail
case "$TAG" in beta|latest) ;; *) exit 1 ;; esac
dir=$(mktemp -d)
jq -er '.[] | select(.publish) | [.dir,.name,.version] | @tsv' <<< "$PLAN" > "$dir/packages"
while read -r p name VERSION; do
  export VERSION
  case "$TAG:$VERSION" in
    beta:*-beta.*) ;;
    latest:*-*) exit 1 ;;
    latest:*) ;;
    *) exit 1 ;;
  esac
  (cd "$p" && pnpm pack --pack-destination "$dir")
  file="$dir/openautoforum-${p##*/}-$VERSION.tgz"
  # pnpm can resolve workspace dependencies in different orders across runs.
  # Sort only dependency maps. Conditional exports must keep their declared order.
  work=$(mktemp -d)
  tar -xzf "$file" -C "$work"
  node -e '
    const fs = require("node:fs")
    const path = process.argv[2]
    const pkg = JSON.parse(fs.readFileSync(path, "utf8"))
    if (pkg.name !== process.argv[1] || pkg.version !== process.env.VERSION) process.exit(1)
    for (const [key,value] of Object.entries(pkg.dependencies ?? {})) {
      if (key.startsWith("@openautoforum/") && !JSON.parse(process.env.PLAN).some(p => p.name === key && p.version === value)) process.exit(1)
    }
    for (const field of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      if (pkg[field]) pkg[field] = Object.fromEntries(Object.keys(pkg[field]).sort().map(k => [k, pkg[field][k]]))
    }
    fs.writeFileSync(path, JSON.stringify(pkg, null, 2) + "\n")' "$name" "$work/package/package.json"
  tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C "$work" -cf - package | gzip -n > "$file"
  hash="sha512-$(openssl dgst -sha512 -binary "$file" | openssl base64 -A)"
  echo "$name $VERSION $hash" >> "$dir/expected"
done < "$dir/packages"
while read -r name VERSION hash; do
  file="$dir/openautoforum-${name##*/}-$VERSION.tgz"
  status=$(curl -sS -o "$dir/info" -w '%{http_code}' "https://registry.npmjs.org/$name/$VERSION")
  case "$status" in
    200) test "$(jq -r .dist.integrity "$dir/info")" = "$hash" ;;
    404)
      if ! npm publish "$file" --access public --tag "$TAG" --ignore-scripts --provenance >"$dir/result" 2>&1; then
        cat "$dir/result"
        # A previous run may still be propagating. Only the exact verified bytes can pass below.
        grep -Fq 'E409' "$dir/result" || exit 1
      fi
      ;;
    *) echo "Unexpected registry response $status for $name"; exit 1 ;;
  esac
done < "$dir/expected"
# A successful PUT can precede public availability by several minutes.
for attempt in {1..60}; do
  ready=true
  while read -r name VERSION hash; do
    if ! curl -fsS "https://registry.npmjs.org/$name/$TAG" |
      jq -e --arg v "$VERSION" --arg h "$hash" '.version == $v and .dist.integrity == $h' >/dev/null; then
      ready=false
      break
    fi
  done < "$dir/expected"
  if "$ready"; then break; fi
  sleep 15
done
"$ready" || { echo "Registry has not exposed all matching tarballs"; exit 1; }
echo "Verified $TAG packages"
