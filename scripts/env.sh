# source me: Pi's own Node (26.15+) and the repo's dev tools first on PATH.
_root="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")/.." && pwd)"
export PATH="$("$_root/scripts/runtime.sh")/node/bin:$_root/node_modules/.bin:$PATH"
unset _root
