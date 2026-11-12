#!/usr/bin/env bash
# Starts the persistent local Verdaccio (http://localhost:4873) in the background. Idempotent.
# Storage: ~/.openauto/verdaccio. Config template: scripts/verdaccio.yaml.
set -euo pipefail

VERDACCIO_VERSION=6.11.1 # exact pin; Verdaccio 6.11 requires Node >= 24
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOME_DIR="${HOME}/.openauto/verdaccio"
REGISTRY="http://localhost:4873"

if curl -fsS "${REGISTRY}/-/ping" >/dev/null 2>&1; then
	echo "Verdaccio already running at ${REGISTRY}"
	exit 0
fi
if (exec 3<>/dev/tcp/127.0.0.1/4873) 2>/dev/null; then
	echo "port 4873 is in use by something that is not a healthy Verdaccio" >&2
	exit 1
fi

mkdir -p "${HOME_DIR}/storage"
# Escape the characters special in this sed replacement (backslash, the # delimiter, &) in the home path.
HOME_DIR_SED="$(printf '%s' "${HOME_DIR}" | sed -e 's/[\\#&]/\\&/g')"
sed "s#__HOME__#${HOME_DIR_SED}#g" "${ROOT}/scripts/verdaccio.yaml" >"${HOME_DIR}/config.yaml"

echo "Starting Verdaccio ${VERDACCIO_VERSION} (log: ${HOME_DIR}/verdaccio.log)"
nohup npx --yes "verdaccio@${VERDACCIO_VERSION}" --config "${HOME_DIR}/config.yaml" \
	>>"${HOME_DIR}/verdaccio.log" 2>&1 </dev/null &
disown

for _ in $(seq 1 90); do
	if curl -fsS "${REGISTRY}/-/ping" >/dev/null 2>&1; then
		echo "Verdaccio ready at ${REGISTRY}"
		exit 0
	fi
	sleep 1
done
echo "Verdaccio did not become ready; see ${HOME_DIR}/verdaccio.log" >&2
exit 1
