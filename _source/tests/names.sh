#!/usr/bin/env bash
# Joins the app's JS as the build does and checks it. Needs npm (fetches eslint + globals into a temp folder).
set -euo pipefail
S="$(cd "$(dirname "$0")/.." && pwd)"; T="$(mktemp -d)"
grep '\.js$' "$S/src/parts.txt" | while read -r f; do cat "$S/src/$f"; echo; done > "$T/app.js"
cp "$S/tests/names.config.mjs" "$T/eslint.config.mjs"; cd "$T"; npm init -y >/dev/null; npm i --silent eslint@9 globals@15 >/dev/null 2>&1
npx eslint app.js && echo "names: all defined"
