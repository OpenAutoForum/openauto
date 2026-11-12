#!/usr/bin/env bash
# Shared by scripts/acceptance.sh and scripts/publish-local.sh: stamps one version onto the 5 public
# packages (backing up each package.json first) and restores them afterwards.

OA_PACKAGES=(packages/standards packages/brand-pack packages/server packs/example-oem packages/cli)

# oa_stamp_versions <root> <backup-dir> <version> <userconfig>
oa_stamp_versions() {
	local root="$1" backup="$2" version="$3" userconfig="$4" p
	mkdir -p "$backup"
	for p in "${OA_PACKAGES[@]}"; do
		cp "${root}/${p}/package.json" "${backup}/${p//\//_}.json"
		(cd "${root}/${p}" && npm pkg set "version=${version}" --userconfig "$userconfig" >/dev/null)
	done
}

# oa_restore_versions <root> <backup-dir>
oa_restore_versions() {
	local root="$1" backup="$2" p
	[ -d "$backup" ] || return 0
	for p in "${OA_PACKAGES[@]}"; do
		[ -f "${backup}/${p//\//_}.json" ] && cp "${backup}/${p//\//_}.json" "${root}/${p}/package.json"
	done
	return 0
}
