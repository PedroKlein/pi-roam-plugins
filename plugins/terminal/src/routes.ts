import { checkValue, type SessionId } from "@earendil-works/pi-roam/v1";
import { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";
import { closeModalRoute, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { App } from "../contract.ts";
import { terminalPlugin } from "../plugin.ts";
import { chatOf } from "./beside.ts";

const web = plugin(terminalPlugin.name);

/** A terminal in the window over the session. */
export const WindowRoute = web.modalRoute("window");

/** The list to open something from. */
export const OpenRoute = web.modalRoute("open");

/** The saved apps, to change them. */
export const AppsRoute = web.modalRoute("apps");

/** The terminals beside the chat. */
export const TerminalsSide = web.sidePart<TerminalId | undefined>("pane");

interface Shown {
	readonly session: SessionId;
	readonly terminal: TerminalId;
}

export const windowRoute: RouteShape<Shown> = {
	parse: ([session, terminal, ...inner]) =>
		session === undefined || checkValue(TerminalId, terminal) !== undefined
			? undefined
			: { value: { session: session as SessionId, terminal: terminal as TerminalId }, inner },
	format: ({ session, terminal }) => [session, terminal],
};

/** The list, or with an app's id the places to open that app in. */
export const openRoute: RouteShape<{ readonly session: SessionId; readonly app?: string }> = {
	parse: ([session, app, ...inner]) =>
		session === undefined
			? undefined
			: { value: { session: session as SessionId, ...(app !== undefined && { app }) }, inner },
	format: ({ session, app }) => (app === undefined ? [session] : [session, app]),
};

export const sessionRoute: RouteShape<SessionId> = {
	parse: ([session, ...inner]) => (session === undefined ? undefined : { value: session as SessionId, inner }),
	format: (session) => [session],
};

export const sideRoute: RouteShape<TerminalId | undefined> = {
	parse: ([terminal, ...inner]) => {
		if (terminal === undefined) {
			return { value: undefined, inner };
		}

		return checkValue(TerminalId, terminal) === undefined ? { value: terminal as TerminalId, inner } : undefined;
	},
	format: (terminal) => (terminal === undefined ? [] : [terminal]),
};

/** Shows a terminal in the window, or beside the chat where the page has room for it there. */
export function showTerminal(session: SessionId, terminal: TerminalId, shows: App["shows"]): void {
	const showBeside = shows === "beside" ? chatOf(session).showBeside : undefined;

	if (showBeside === undefined) {
		openModalRoute(WindowRoute, windowRoute.format({ session, terminal }));
	} else {
		closeModalRoute();
		showBeside(terminal);
	}
}
