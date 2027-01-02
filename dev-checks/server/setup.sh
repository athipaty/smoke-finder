#!/bin/sh
# Copies the backend files under test and installs what they need.
# Usage: sh setup.sh /path/to/center-kitchen-backend
set -e
cd "$(dirname "$0")"
rm -rf copy; mkdir -p copy/routes copy/models copy/jobs
cp -r "$1/routes/smoke" copy/routes/; cp -r "$1/models/smoke" copy/models/; cp "$1/jobs/smokeDigest.js" copy/jobs/
[ -f package.json ] || echo '{"private":true}' > package.json
npm i --no-save --silent mongoose express compression express-rate-limit axios web-push node-cron github:athipaty/smoke-finder
