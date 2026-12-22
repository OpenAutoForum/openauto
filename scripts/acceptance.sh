#!/usr/bin/env bash
# Publishes the 5 public packages to a throwaway local Verdaccio and proves that
# `npx @openautoforum/cli start` works from a clean container with no workspace mounted.
#
# Usage: scripts/acceptance.sh [--tunnel]
set -euo pipefail

MODE=localhost
case "${1:-}" in
	"") ;;
	--tunnel) MODE=tunnel ;;
	*) echo "usage: $0 [--tunnel]" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# shellcheck source=lib/version-stamp.sh
source "${ROOT}/scripts/lib/version-stamp.sh"
PACKAGES=("${OA_PACKAGES[@]}")
SHA="$(git rev-parse --short HEAD)"
VERSION="0.0.0-acceptance.${SHA}"
PORT=4873
REGISTRY="http://localhost:${PORT}"
SUFFIX="$$"
NETWORK="oa-acceptance-net-${SUFFIX}"
VERDACCIO="oa-verdaccio-${SUFFIX}"
CLIENT="oa-acceptance-client-${SUFFIX}"
# Under $HOME (not /var/folders) so Docker VMs such as Colima can bind-mount it.
TMP="$(mktemp -d "${HOME}/.openauto-acceptance.XXXXXX")"
BACKUP="${TMP}/package-json-backup"

step() { printf '\n==> %s\n' "$*"; }
die() { printf 'ACCEPTANCE FAILED: %s\n' "$*" >&2; exit 1; }

restore_versions() { oa_restore_versions "$ROOT" "$BACKUP"; }

cleanup() {
	local code=$?
	set +e
	restore_versions
	docker rm -f "$CLIENT" >/dev/null 2>&1
	docker rm -f "$VERDACCIO" >/dev/null 2>&1
	docker network rm "$NETWORK" >/dev/null 2>&1
	rm -rf "$TMP"
	if [ "$code" -eq 0 ]; then echo; echo "ACCEPTANCE PASSED (${MODE}, ${VERSION})"; fi
	exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

command -v docker >/dev/null || die "docker is required"
if [ -n "$(git status --porcelain -- "${PACKAGES[@]}")" ]; then
	die "package directories have uncommitted changes; commit or stash them first"
fi

step "Starting Verdaccio (${REGISTRY})"
if (exec 3<>"/dev/tcp/127.0.0.1/${PORT}") 2>/dev/null; then
	die "port ${PORT} is already in use; stop whatever listens on it (another Verdaccio?) and retry"
fi
mkdir -p "${TMP}/verdaccio/storage"
cat >"${TMP}/verdaccio/config.yaml" <<'EOF'
listen: 0.0.0.0:4873
storage: /verdaccio/storage
auth:
  htpasswd:
    file: /verdaccio/storage/htpasswd
    max_users: 100
uplinks:
  npmjs:
    url: https://registry.npmjs.org/
packages:
  '@openautoforum/*':
    access: $all
    publish: $authenticated
  '**':
    access: $all
    proxy: npmjs
log: { type: stdout, format: pretty, level: warn }
EOF
chmod -R 777 "${TMP}/verdaccio"
docker network create "$NETWORK" >/dev/null
docker run -d --name "$VERDACCIO" --network "$NETWORK" -p "127.0.0.1:${PORT}:4873" \
	-v "${TMP}/verdaccio:/verdaccio/conf" -v "${TMP}/verdaccio/storage:/verdaccio/storage" \
	-e VERDACCIO_PORT=4873 \
	verdaccio/verdaccio:6 verdaccio --config /verdaccio/conf/config.yaml >/dev/null
for _ in $(seq 1 60); do
	curl -fsS "${REGISTRY}/-/ping" >/dev/null 2>&1 && break
	sleep 1
done
curl -fsS "${REGISTRY}/-/ping" >/dev/null || die "Verdaccio did not become ready"

step "Creating a throwaway Verdaccio user"
TOKEN="$(curl -fsS -X PUT -H 'Content-Type: application/json' \
	-d '{"name":"acceptance","password":"acceptance-pass-1","email":"acceptance@example.com"}' \
	"${REGISTRY}/-/user/org.couchdb.user:acceptance" |
	node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).token))')"
[ -n "$TOKEN" ] || die "could not create a Verdaccio user"
# Temporary userconfig: the user-level ~/.npmrc is never read or sent to Verdaccio.
USERCONFIG="${TMP}/npmrc"
printf '//localhost:%s/:_authToken=%s\nregistry=%s\n' "$PORT" "$TOKEN" "$REGISTRY" >"$USERCONFIG"
export npm_config_userconfig="$USERCONFIG"
export NPM_CONFIG_USERCONFIG="$USERCONFIG"

step "Setting package versions to ${VERSION} (restored on exit)"
oa_stamp_versions "$ROOT" "$BACKUP" "$VERSION" "$USERCONFIG"
# publishConfig.provenance is for npmjs CI; a local registry cannot attest it (restored with the backup).
for p in "${PACKAGES[@]}"; do
	(cd "$p" && npm pkg set publishConfig.provenance=false --userconfig "$USERCONFIG" >/dev/null)
done

step "Building"
pnpm build

step "Publishing to ${REGISTRY}"
SCOPE_REGISTRY="$(pnpm config get @openautoforum:registry 2>/dev/null || true)"
case "$SCOPE_REGISTRY" in
	""|undefined|"http://localhost:4873/") ;;
	*) die "@openautoforum:registry resolves to ${SCOPE_REGISTRY}; refusing to publish" ;;
esac
[ "$REGISTRY" = "http://localhost:4873" ] || die "refusing to publish to ${REGISTRY}"
for p in "${PACKAGES[@]}"; do
	echo "--- ${p}"
	(cd "$p" && pnpm publish --registry "$REGISTRY" --no-git-checks --tag acceptance)
done

step "Checking workspace:* rewrites in published manifests"
for name in standards brand-pack server example-oem cli; do
	manifest="$(curl -fsS "${REGISTRY}/@openautoforum%2f${name}/${VERSION}")"
	if printf '%s' "$manifest" | grep -q 'workspace:'; then die "@openautoforum/${name} still contains workspace: ranges"; fi
	printf '%s' "$manifest" | node -e '
		let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
			const m=JSON.parse(s);
			const deps=Object.entries({...m.dependencies}).filter(([k])=>k.startsWith("@openautoforum/"));
			console.log(m.name+"@"+m.version, deps.map(([k,v])=>k+"@"+v).join(", ")||"(no internal deps)");
			for(const [k,v] of deps) if(v!==process.argv[1]) {console.error("unexpected range "+k+"@"+v);process.exit(1)}
		})' "$VERSION" || die "bad internal dependency range in @openautoforum/${name}"
done

step "Running the CLI from a clean node:24-alpine container (${MODE})"
cat >"${TMP}/inner.sh" <<'EOF'
set -eu
REG="http://${VERDACCIO}:4873"
CLI="@openautoforum/cli@${VERSION}"
export npm_config_update_notifier=false
npx --yes --registry "$REG" "$CLI" --help >/dev/null
echo "npx resolved ${CLI} from ${REG}"
if [ "$MODE" = tunnel ]; then
	npx --yes --registry "$REG" "$CLI" start --port 3200 --tunnel >/tmp/start.log 2>&1 &
else
	npx --yes --registry "$REG" "$CLI" start --port 3200 >/tmp/start.log 2>&1 &
fi
SERVER=$!
dump() { echo "--- start log"; cat /tmp/start.log; }
trap 'kill $SERVER 2>/dev/null || true' EXIT

echo "waiting for http://127.0.0.1:3200/health"
ok=0
for _ in $(seq 1 120); do
	if ! kill -0 $SERVER 2>/dev/null; then echo "server exited early"; dump; exit 1; fi
	if wget -qO- http://127.0.0.1:3200/health >/dev/null 2>&1; then ok=1; break; fi
	sleep 1
done
[ "$ok" = 1 ] || { echo "health check timed out"; dump; exit 1; }
echo "health OK"

if [ "$MODE" = tunnel ]; then
	TARGET=""
	for _ in $(seq 1 90); do
		TARGET="$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' /tmp/start.log | head -n1 || true)"
		[ -n "$TARGET" ] && break
		if ! kill -0 $SERVER 2>/dev/null; then echo "server exited before printing a tunnel URL"; dump; exit 1; fi
		sleep 1
	done
	[ -n "$TARGET" ] || { echo "no tunnel URL printed"; dump; exit 1; }
	echo "tunnel URL: $TARGET"
else
	TARGET="http://127.0.0.1:3200"
fi

echo "--- smoke $TARGET"
npx --yes --registry "$REG" "$CLI" smoke "$TARGET" || { dump; exit 1; }
echo "--- oauth-smoke $TARGET"
npx --yes --registry "$REG" "$CLI" oauth-smoke "$TARGET" || { dump; exit 1; }
EOF
docker run --rm --name "$CLIENT" --network "$NETWORK" \
	-e "VERDACCIO=${VERDACCIO}" -e "VERSION=${VERSION}" -e "MODE=${MODE}" \
	-v "${TMP}/inner.sh:/inner.sh:ro" \
	node:24-alpine sh /inner.sh

step "Working tree check"
restore_versions
if [ -n "$(git status --porcelain -- "${PACKAGES[@]}")" ]; then die "working tree modified by the run"; fi
