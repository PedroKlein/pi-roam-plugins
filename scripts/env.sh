# source me: Pi's own Node (26.15+) and the repo's dev tools first on PATH.
_root="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
export PATH="$("$_root/scripts/runtime.sh")/node/bin:$_root/node_modules/.bin:$PATH"
unset _root
# Headless Chromium for browser tests (openPage): Playwright's headless shell, when installed.
if [ -z "${CHROMIUM_BIN:-}" ]; then
	for _bin in "$HOME"/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell; do
		[ -x "$_bin" ] && export CHROMIUM_BIN="$_bin"
	done
	unset _bin
fi
