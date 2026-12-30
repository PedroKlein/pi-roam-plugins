import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { type Action, useAction } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { App } from "../contract.ts";
import { type Openable, openApp, SHELL } from "./opening.ts";
import { OpenRoute, openRoute, showTerminal } from "./routes.ts";
import type { SessionHere } from "./session-here.ts";
import { useWords } from "./words.ts";

export type Open = (
	app: Openable & Partial<Pick<App, "id">>,
	shows: App["shows"],
	at?: Location,
) => ReturnType<Action["run"]>;

/** Opens an app and shows it; a session without a folder asks for one first. */
export function useOpen(here: SessionHere): { readonly open: Open; readonly action: Action } {
	const t = useWords();
	const action = useAction();

	const open: Open = async (app, shows, at) =>
		action.run(async (ctx) => {
			const terminal = await openApp(here, app, at, t, ctx);

			if (terminal === undefined) {
				openModalRoute(OpenRoute, openRoute.format({ session: here.session, app: app.id ?? SHELL }));
			} else {
				showTerminal(here.session, terminal, shows);
			}
		});

	return { open, action };
}
