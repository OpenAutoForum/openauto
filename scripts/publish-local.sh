#!/usr/bin/env bash
# Builds and publishes the 5 public packages to the local Verdaccio (pnpm registry:local) under the
# `local` dist-tag. Version: 0.0.0-local.<shortsha>, plus .<epoch> when the tree is dirty.
# package.json files are restored afterwards and the working tree is asserted unchanged.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=lib/version-stamp.sh
source "${ROOT}/scripts/lib/version-stamp.sh"

REGISTRY="http://localhost:4873"
die() { printf 'PUBLISH-LOCAL FAILED: %s\n' "$*" >&2; exit 1; }

curl -fsS "${REGISTRY}/-/ping" >/dev/null 2>&1 || die "Verdaccio is not running; run: pnpm registry:local"

BEFORE="$(git status --porcelain)"
SHA="$(git rev-parse --short HEAD)"
VERSION="0.0.0-local.${SHA}"
[ -z "$BEFORE" ] || VERSION="${VERSION}.$(date +%s)"

TMP="$(mktemp -d "${TMPDIR:-/tmp}/openauto-publish-local.XXXXXX")"
BACKUP="${TMP}/package-json-backup"
# Dummy token scoped to localhost only; the user-level ~/.npmrc is never read.
USERCONFIG="${TMP}/npmrc"
printf '//localhost:4873/:_authToken=local-dummy-token\nregistry=%s\n' "$REGISTRY" >"$USERCONFIG"
export npm_config_userconfig="$USERCONFIG" NPM_CONFIG_USERCONFIG="$USERCONFIG"

cleanup() {
	local code=$?
	set +e
	oa_restore_versions "$ROOT" "$BACKUP"
	rm -rf "$TMP"
	exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

published() { # <name>
	curl -fsS -o /dev/null "${REGISTRY}/@openautoforum%2f${1}/${VERSION}" 2>/dev/null
}

all_published=1
for p in "${OA_PACKAGES[@]}"; do published "$(basename "$p")" || all_published=0; done

if [ "$all_published" = 1 ]; then
	echo "${VERSION} already published; re-pointing dist-tag local"
else
	echo "==> Stamping ${VERSION} (restored on exit)"
	oa_stamp_versions "$ROOT" "$BACKUP" "$VERSION" "$USERCONFIG"
	# publishConfig.provenance is for npmjs CI; a local registry cannot attest it (restored with the backup).
	for p in "${OA_PACKAGES[@]}"; do
		(cd "$p" && npm pkg set publishConfig.provenance=false --userconfig "$USERCONFIG" >/dev/null)
	done
	echo "==> Building"
	pnpm build
	echo "==> Publishing to ${REGISTRY}"
	for p in "${OA_PACKAGES[@]}"; do
		echo "--- ${p}"
		(cd "$p" && pnpm publish --registry "$REGISTRY" --no-git-checks --tag local)
	done
	oa_restore_versions "$ROOT" "$BACKUP"
fi

for p in "${OA_PACKAGES[@]}"; do
	npm dist-tag add "@openautoforum/$(basename "$p")@${VERSION}" local --registry "$REGISTRY" >/dev/null
done

AFTER="$(git status --porcelain)"
[ "$BEFORE" = "$AFTER" ] || die "working tree changed during publish (before/after git status differ)"
echo "Published @openautoforum/*@local -> ${VERSION}"
