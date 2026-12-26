// Holding Cmd+Shift (Ctrl+Shift off a Mac) alone turns Pinpoint on for as long as it is held. Any other key ends it,
// so a shortcut such as Cmd+Shift+P only flashes it on until its letter.

const MODIFIERS = new Set(["Meta", "Control", "Shift"]);

/** Calls `change` with `true` when Cmd+Shift starts being held alone in `window`, `false` when the hold ends. */
export function watchHold(window: Window, change: (held: boolean) => void): () => void {
	let held = false;

	const set = (next: boolean) => {
		if (next !== held) {
			held = next;
			change(next);
		}
	};

	const down = (event: KeyboardEvent) => {
		set(MODIFIERS.has(event.key) && (event.metaKey || event.ctrlKey) && event.shiftKey);
	};

	const up = (event: KeyboardEvent) => {
		if (MODIFIERS.has(event.key)) {
			set(false);
		}
	};

	const leave = () => {
		set(false);
	};

	window.addEventListener("keydown", down, true);
	window.addEventListener("keyup", up, true);
	window.addEventListener("blur", leave);

	return () => {
		window.removeEventListener("keydown", down, true);
		window.removeEventListener("keyup", up, true);
		window.removeEventListener("blur", leave);
	};
}
