// A command for each saved app, with its key. The commands follow the sessions on the page, since each place has apps
// of its own.
import {
	contribute,
	type FacetHost,
	type FacetSelf,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { type Command, command, type KeyBinding, TerminalIcon, useCommand } from "@earendil-works/pi-roam/v1/web";
import { Commands } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useEffect } from "react";
import type { App } from "../contract.ts";
import { messages } from "../messages.ts";
import { terminalPlugin } from "../plugin.ts";

export const OpenAnApp: Command = {
	id: terminalPlugin.id("open"),
	title: messages.message("openTerminal"),
	icon: TerminalIcon,
	keys: ["ctrl+shift+a"],
};

/** Pi Roam's own, which also opens a shell where Pi works. */
export const ROAMS_SHELL: Command = { id: "pi.terminals.new", title: messages.message("newTerminal") };

export function commandOf({ id, name, key }: App): Command {
	const keys: readonly KeyBinding[] = key === undefined ? [] : [key];

	return { id: terminalPlugin.id(`app-${id}`), title: messages.message("openApp", name), icon: TerminalIcon, keys };
}

const declared = new Map<SessionId, readonly App[]>();
let publish: () => void = () => undefined;

export function appCommands(host: FacetHost<PiRoamPrincipal>, page: FacetSelf): void {
	command(page, OpenAnApp);

	contribute(host, terminalPlugin.id("app-commands"), (self) => {
		const current = (): readonly Command<unknown>[] => {
			const all = [...declared.values()].flat().map(commandOf);

			return [...new Map(all.map((each) => [each.id, each])).values()];
		};

		const commands = self.writable(current());
		self.contribute(Commands, commands);

		publish = () => {
			commands.set(current());
		};
	});
}

/** Declares the commands of the apps the session has, while its chat is on the page. */
export function useDeclared(session: SessionId, apps: readonly App[]): void {
	const now = JSON.stringify(apps);

	useEffect(() => {
		declared.set(session, JSON.parse(now) as readonly App[]);
		publish();

		return () => {
			declared.delete(session);
			publish();
		};
	}, [session, now]);
}

interface AppKeysProps {
	readonly apps: readonly App[];
	readonly onOpen: (app: App) => Promise<unknown>;
}

/** Answers the apps' keys where it stands. */
export function AppKeys({ apps, onOpen }: AppKeysProps): ReactNode {
	return apps.map((app) => <AppKey app={app} key={app.id} onOpen={onOpen} />);
}

function AppKey({ app, onOpen }: { readonly app: App; readonly onOpen: AppKeysProps["onOpen"] }): null {
	useCommand(commandOf(app), async () => onOpen(app));

	return null;
}
