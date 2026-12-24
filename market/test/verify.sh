#!/usr/bin/env bash
set -euo pipefail
node market/local.mjs --setup --test
node --env-file=.env.test market/server.mjs &
testpid=$!
PORT=3200 ORIGIN=http://127.0.0.1:3200 node market/server.mjs &
readpid=$!
trap 'kill "$testpid" "$readpid" 2>/dev/null || true' EXIT
for port in 3100 3200; do curl --retry 8 --retry-connrefused --fail --silent --show-error "http://127.0.0.1:$port/health"; done
kill -0 "$testpid" "$readpid"
npm test
node market/test/perms.mjs
node market/test/browser.mjs
python3 market/test/crawl.py 3100
python3 market/test/crawl.py 3200
bash market/test/restore.sh
