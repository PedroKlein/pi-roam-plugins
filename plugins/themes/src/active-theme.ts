import { mkdir, readFile, watch } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Context, reportWarning } from "@earendil-works/pi-roam/v1";
import { stylesOf } from "./theme-file.ts";

/** Tells `changed` the active theme's styles now and after each `themes set`, until `ctx` ends. */
export async function followActiveTheme(
	changed: (styles: Record<string, string> | null) => void,
	ctx: Context,
): Promise<void> {
	const folder = join(process.env["XDG_STATE_HOME"] ?? join(homedir(), ".local", "state"), "themes");
	const signal = ctx.abortSignal;

	try {
		// The CLI makes it at its first `themes set`, which may come later.
		await mkdir(folder, { recursive: true });
		const events = watch(folder, signal === undefined ? {} : { signal })[Symbol.asyncIterator]();
		let ended = false;

		while (!ended) {
			// Asked for before the read, so a switch during it is read too.
			const event = events.next();
			// It can fail during the read, before the await below: unhandled, that ends the server.
			event.catch(() => undefined);
			changed(await activeStyles(folder, ctx));
			ended = (await event).done === true;
		}
	} catch (error) {
		if (signal?.aborted !== true) {
			reportWarning(`themes: not following ${folder}: ${String(error)}`, ctx);
		}
	}
}

async function activeStyles(folder: string, ctx: Context): Promise<Record<string, string> | null> {
	try {
		return stylesOf(await readFile(join(folder, "current", "theme.json"), "utf8"));
	} catch (error) {
		reportWarning(`themes: the active theme can't be read: ${String(error)}`, ctx);

		return null;
	}
}
