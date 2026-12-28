#!/usr/bin/env bash
# Stellt aus web/ die fertige Fassung in dist/ zusammen (für GitHub Pages und die APK).
# Aufruf: werkzeuge/bauen.sh [Versionsnummer]
set -euo pipefail
cd "$(dirname "$0")/.."
CODE="${1:-1}"
rm -rf dist && cp -r web dist
sed -i "s/__VERSION__/$CODE/" dist/sw.js
touch dist/.nojekyll
echo "dist/ für Version $CODE: $(du -sh dist | cut -f1)"
