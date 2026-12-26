// The page side: the active theme's styles on the page's root, over Pi's own colours.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { ActiveTheme } from "./contract.ts";
import { REMEMBERED } from "./src/remembered.ts";

export default defineFacet((_host, self) => {
	pageHold(self, ThemeHold);
});

const READ = ["styles"] as const;

function ThemeHold() {
	const hold = useHeld(ActiveTheme, {}, READ);
	const styles = hold.kind === "ready" ? hold.held.data.styles : undefined;
	const drawn = hold.kind === "unavailable" ? null : styles;

	useLayoutEffect(() => {
		if (drawn !== undefined) {
			draw(drawn ?? {});
			remember(drawn);
		}
	}, [drawn]);

	useLayoutEffect(
		() => () => {
			draw({});
		},
		[],
	);

	return null;
}

function draw(styles: Readonly<Record<string, string>>): void {
	const { style } = document.documentElement;

	for (const name of Array.from(style)) {
		if (name === "color-scheme" || name.startsWith("--semantic-color-")) {
			style.removeProperty(name);
		}
	}

	for (const [name, value] of Object.entries(styles)) {
		style.setProperty(name, value);
	}

	redrawTerminals();
}

/** Terminals read the page's colours again only when the root's `data-color-scheme` is written, changed or not. */
function redrawTerminals(): void {
	const root = document.documentElement;
	const scheme = root.getAttribute("data-color-scheme");
	root.setAttribute("data-color-scheme", scheme ?? "");

	if (scheme === null) {
		root.removeAttribute("data-color-scheme");
	}
}

function remember(styles: Readonly<Record<string, string>> | null): void {
	try {
		if (styles === null) {
			localStorage.removeItem(REMEMBERED);
		} else {
			localStorage.setItem(REMEMBERED, JSON.stringify(styles));
		}
	} catch {
		// Storage refused or full: the next load shows Pi's own colours until the server answers.
	}
}
