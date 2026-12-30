#!/usr/bin/env bash
# Copies what kinds of artifacts share into each of them, since a plugin may import nothing from outside its folder.
# With --check it only says which copies differ.
set -euo pipefail
cd "$(dirname "$0")/.."

for copy in plugins/*/artifacts; do
	if [ "${1:-}" = "--check" ]; then
		diff -r plugins/artifacts/share "$copy" || { echo "$copy differs: run npm run share"; exit 1; }
	else
		rm -rf "$copy" && cp -R plugins/artifacts/share "$copy"
	fi
done
