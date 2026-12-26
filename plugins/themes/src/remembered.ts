import { themesPlugin } from "../plugin.ts";

/** The `localStorage` key of the styles this browser drew last. */
export const REMEMBERED = themesPlugin.id("remembered");

/** Draws the remembered styles before the first paint, so a reload doesn't flash Pi's own colours. */
export const REMEMBERED_SCRIPT = `(() => {
	try {
		const styles = JSON.parse(localStorage.getItem(${JSON.stringify(REMEMBERED)})) ?? {};
		for (const name in styles) document.documentElement.style.setProperty(name, styles[name]);
	} catch {}
})();`;
