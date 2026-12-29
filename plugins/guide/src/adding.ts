// Adds a plugin from its folder beside Guide's, or turns on one that is off. Pi lets owners do it, nobody else.

import type { Static } from "@earendil-works/pi-roam/v1";
import { ControlPlugins, type SwitchedAnswer } from "@earendil-works/pi-roam/v1/control";
import { type Action, useAction, useHost, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Bench } from "../contract.ts";
import { messages } from "../messages.ts";
import { nameOf, type PluginId } from "./catalog.ts";

export interface Adding {
	readonly add: () => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
	/** The plugin is in, and Pi has to restart before it runs. */
	readonly restart: boolean;
}

export function useAdding(id: PluginId, isOff: boolean): Adding {
	const { t } = useMessages(messages);
	const host = useHost();
	const action: Action = useAction();
	const [restart, setRestart] = useState(false);

	const add = async (): Promise<void> => {
		await action.run(async (context) =>
			host.root(async (ctx) => {
				const control = await ctx.get(ControlPlugins, {});

				if (isOff) {
					const answer = await control.switch({ plugins: [nameOf(id)], on: true }, ctx);
					refuseUnlessOn(answer, t("addFailed"));

					return;
				}

				const source = await (await ctx.get(Bench, {})).folder({ id }, ctx);

				if (source === null) {
					throw new Error(t("noFolder"));
				}

				const found = await control.lookUp({ source }, ctx);

				if (found.kind !== "ready") {
					throw new Error(t("addFailed"));
				}

				const answer = await control.install({ ticket: found.ticket, turnOn: found.offered }, ctx);

				if (answer.kind !== "installed") {
					throw new Error(t("addFailed"));
				}

				setRestart(answer.restartNeeded);
			}, context),
		);
	};

	return { add, pending: action.pending, error: action.error, restart };
}

function refuseUnlessOn(answer: Static<typeof SwitchedAnswer>, why: string): void {
	if (answer.kind === "refused") {
		throw new Error(why);
	}
}
