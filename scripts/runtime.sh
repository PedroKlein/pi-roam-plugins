#!/usr/bin/env bash
# Prints the newest Pi Roam runtime folder on this Mac (the desktop app installs one per version).
set -euo pipefail
base="${PI_RUNTIME_ROOT:-$HOME/Library/Application Support/Pi/runtime}"
newest=$(ls -td "$base"/*/ 2>/dev/null | head -1)
[ -n "$newest" ] || { echo "no Pi Roam runtime under $base" >&2; exit 1; }
echo "${newest%/}"
