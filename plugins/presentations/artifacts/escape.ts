// Escape closes what is open on an artifact before the window around it, wherever the focus is; the newest of them first.
import { useEffect, useEffectEvent } from "react";

const open: symbol[] = [];

export function useEscape(onEscape: () => void): void {
	const leave = useEffectEvent(onEscape);

	useEffect(() => {
		const own = Symbol("open");
		open.push(own);

		const listen = (event: KeyboardEvent): void => {
			if (event.key === "Escape" && !event.isComposing && open.at(-1) === own) {
				event.stopImmediatePropagation();
				leave();
			}
		};

		// Ahead of the window's own dialog, which listens to the document.
		window.addEventListener("keydown", listen, true);

		return () => {
			open.splice(open.indexOf(own), 1);
			window.removeEventListener("keydown", listen, true);
		};
	}, []);
}
