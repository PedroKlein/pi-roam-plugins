// A shortcut as macOS registers it.
import type { Shortcut } from "../contract.ts";

/** Carbon's key codes: places on the keyboard, as `KeyboardEvent.code` names them. */
const CODES: Readonly<Record<string, number>> = {
	...{ KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyH: 4, KeyG: 5, KeyZ: 6, KeyX: 7, KeyC: 8, KeyV: 9 },
	...{ KeyB: 11, KeyQ: 12, KeyW: 13, KeyE: 14, KeyR: 15, KeyY: 16, KeyT: 17, KeyO: 31, KeyU: 32, KeyI: 34, KeyP: 35 },
	...{ KeyL: 37, KeyJ: 38, KeyK: 40, KeyN: 45, KeyM: 46 },
	...{ Digit1: 18, Digit2: 19, Digit3: 20, Digit4: 21, Digit6: 22, Digit5: 23, Digit9: 25, Digit7: 26, Digit8: 28 },
	...{ Digit0: 29, Equal: 24, Minus: 27, BracketRight: 30, BracketLeft: 33, Quote: 39, Semicolon: 41, Backslash: 42 },
	...{ Comma: 43, Slash: 44, Period: 47, Backquote: 50, Space: 49, Enter: 36, Tab: 48, Backspace: 51 },
	...{ F1: 122, F2: 120, F3: 99, F4: 118, F5: 96, F6: 97, F7: 98, F8: 100, F9: 101, F10: 109, F11: 103, F12: 111 },
	...{ F13: 105, F14: 107, F15: 113, F16: 106, F17: 64, F18: 79, F19: 80 },
	...{ ArrowLeft: 123, ArrowRight: 124, ArrowDown: 125, ArrowUp: 126 },
};

/** `undefined` for a key macOS has no code for here. */
export function carbonOf(shortcut: Shortcut): { readonly code: number; readonly modifiers: number } | undefined {
	const code = CODES[shortcut.code];

	const modifiers =
		(shortcut.command ? 0x100 : 0) +
		(shortcut.shift ? 0x200 : 0) +
		(shortcut.option ? 0x800 : 0) +
		(shortcut.control ? 0x1000 : 0);

	return code === undefined ? undefined : { code, modifiers };
}
