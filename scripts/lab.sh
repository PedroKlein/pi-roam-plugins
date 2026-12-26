#!/usr/bin/env bash
# A throwaway Pi with this repo's plugins and a fake model provider, for seeing and driving them apart from the Pi
# you work in.
set -euo pipefail

usage() {
	cat <<'EOF'
Usage: scripts/lab.sh <command> [plugin…]

  up [plugin…]  Start the lab Pi, install the plugins (all of plugins/ by default) and the fake model provider,
                and print an owner sign-in link
  link          Print a new owner sign-in link
  apply         Build the plugins changed since the last start or apply and roll them out to the lab Pi
  status        Say whether the lab Pi runs
  logs          Follow the lab Pi's server log
  down          Stop the lab Pi and delete its folder

PI_LAB names the lab Pi (default "lab"; its folder is /tmp/pi-<name>), so agents working at once each use their own.
It listens on a free port, kept across starts; PI_LAB_PORT picks one instead.
EOF
}

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
runtime="$("$root/scripts/runtime.sh")"
roam="$runtime/pi-roam/node_modules/@earendil-works/pi-roam"
dir="/tmp/pi-${PI_LAB:-lab}"
port="${PI_LAB_PORT:-}"

pi_roam() {
	"$runtime/node/bin/node" "$roam/dist/pi-roam.js" --dir "$dir" "$@"
}

start() {
	pi_roam ${port:+--port "$port"} | grep -o 'http://[^ ]*/sign-in/owner/[^ ]*'
}

# Pi Roam's own test model provider, renamed: a plugin outside Pi Roam may not hold a pi.* name, and needs a version.
install_faux_model() {
	local faux="$dir/faux-model"
	rm -rf "$faux"
	cp -R "$roam/src/api/v1/testing/faux-model-provider" "$faux"
	sed -i.bak 's/pi\.test-model-provider/lab.faux-model/g; s/"title": "Test model provider"/"title": "Fake models", "version": "0.0.0"/' \
		"$faux"/*.ts "$faux/plugin.json"
	rm -f "$faux"/*.bak
	pi_roam plugin install "$faux" --yes >/dev/null
}

case "${1:-}" in
up)
	shift
	link="$(start)"
	if [ $# -eq 0 ]; then
		set -- "$root"/plugins/*/
	fi
	for plugin in "$@"; do
		folder="$(cd "$root/plugins/$(basename "$plugin")" && pwd)"
		pi_roam plugin install "$folder" --yes >/dev/null
	done
	install_faux_model
	pi_roam plugin list | grep '^yours' || true
	echo "$link"
	;;
link) start ;;
apply) pi_roam apply ;;
status) pi_roam status ;;
logs) tail -f "$dir/logs/server.log" ;;
down)
	pi_roam stop || true
	rm -rf "$dir"
	;;
-h | --help | help) usage ;;
*)
	usage >&2
	exit 2
	;;
esac
