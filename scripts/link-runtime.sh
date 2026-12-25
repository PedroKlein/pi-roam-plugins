#!/usr/bin/env bash
# Links the running Pi Roam's packages into node_modules beside the dev tools npm installs: Pi Roam isn't on npm, so
# plugins compile and test against the runtime the desktop app ships. Run after `npm install` and after a Pi update.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
rt="$("$root/scripts/runtime.sh")/pi-roam/node_modules"
cd "$root/node_modules"
for entry in "$rt"/*; do
	name=$(basename "$entry")
	if [[ $name == @* ]]; then
		mkdir -p "$name"
		for scoped in "$entry"/*; do
			sub=$(basename "$scoped")
			# pi-roam is copied, not linked: its config files are resolved relative to it.
			if [ "$sub" = pi-roam ]; then rm -rf "$name/pi-roam"; cp -R "$scoped" "$name/pi-roam"; continue; fi
			[ -e "$name/$sub" ] || ln -s "$scoped" "$name/$sub"
		done
	else
		[ -e "$name" ] || ln -s "$entry" "$name"
	fi
done
mkdir -p .bin
ln -sf ../@earendil-works/pi-roam/dist/pi-roam.js .bin/pi-roam
echo "linked $rt"
