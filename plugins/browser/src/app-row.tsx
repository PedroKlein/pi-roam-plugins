// The owners' row in This Pi's settings choosing the agents' browser app.
import { ErrorLine, PickRow, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { JSX } from "react";
import { BrowserApp } from "../contract.ts";
import { messages } from "../messages.ts";

const FIELDS = ["chosen", "installed"] as const;
// PickRow's values are strings: agent-browser's own app has none of its own.
const OWN = "";

/** A pick of the browser app, among those installed on This device; nothing for whom isn't an owner. */
export function BrowserAppRow(): JSX.Element | null {
	const { t } = useMessages(messages);
	const hold = useHeld(BrowserApp, {}, FIELDS);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);

	if (hold.kind !== "ready") {
		return null;
	}

	const { chosen, installed } = hold.held.data;
	const listed = chosen === null || installed.some(({ path }) => path === chosen);

	const options = [
		{ value: OWN, label: t("ownChrome") },
		...installed.map(({ name, path }) => ({ value: path, label: name })),
		...(listed ? [] : [{ value: chosen, label: chosen }]),
	];

	return (
		<>
			<PickRow
				data={{ "data-browser-app": "" }}
				label={t("browserApp")}
				onPick={(value) =>
					void action.run(async (ctx) => hold.held.plain.choose({ path: value === OWN ? null : value }, ctx))
				}
				options={options}
				pending={action.pending}
				presentation="dropdown"
				value={chosen ?? OWN}
			/>
			<ErrorLine text={action.error} />
		</>
	);
}
