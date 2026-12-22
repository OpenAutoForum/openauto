#!/usr/bin/env bash
set -euo pipefail
cd "$(mktemp -d)"
npm init -y >/dev/null
specs=()
while read -r spec; do specs+=("$spec"); done < <(jq -r '.[] | .name + "@" + .version' <<< "$PLAN")
npm install --ignore-scripts --prefer-online "${specs[@]}"
node -e 'for(const {name,version} of JSON.parse(process.env.PLAN)) {
  require("node:assert/strict").equal(require("./node_modules/"+name+"/package.json").version,version)
}'
npm ls --all >/dev/null
cli=./node_modules/.bin/openauto
"$cli" start --port 3200 >server.log 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
curl --retry 12 --retry-connrefused --retry-delay 1 -fsS http://127.0.0.1:3200/health >/dev/null
kill -0 "$pid"
"$cli" smoke http://127.0.0.1:3200
"$cli" oauth-smoke http://127.0.0.1:3200
