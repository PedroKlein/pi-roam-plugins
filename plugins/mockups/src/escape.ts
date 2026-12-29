// Escape closes what is open on the canvas before the window around it, wherever the focus is.
import { useEffect, useEffectEvent } from "react";

export function useEscape(onEscape: () => void): void {
	const leave = useEffectEvent(onEscape);

	useEffect(() => {
		const listen = (event: KeyboardEvent): void => {
			if (event.key === "Escape" && !event.isComposing) {
				event.stopImmediatePropagation();
				leave();
			}
		};

		// Ahead of the window's own dialog, which listens to the document.
		window.addEventListener("keydown", listen, true);

		return () => {
			window.removeEventListener("keydown", listen, true);
		};
	}, []);
}
