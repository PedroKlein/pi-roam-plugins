// What the chat keeps of threads that were archived or given more to do: a quiet line each.
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { ArchiveIcon, CheckIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Archived, Told } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";

export function coordinatorToolCards(self: FacetSelf): void {
	toolCard(self, "archive_threads", {
		describe: () => ({ kind: "tool", verb: messages.message("archived") }),
		running: () => ({ kind: "tool", verb: messages.message("archiving") }),
		standalone: true,
		item: ArchivedLine,
	});

	toolCard(self, "tell_thread", {
		describe: () => ({ kind: "tool", verb: messages.message("gaveThreadMore") }),
		running: () => ({ kind: "tool", verb: messages.message("givingMore") }),
		standalone: true,
		item: ToldLine,
	});
}

function ArchivedLine({ call }: { readonly call: ItemCall }): ReactNode {
	const { t } = useMessages(messages);
	const names = (call.subject?.["did"] as Archived | undefined)?.names ?? [];
	const [name] = names;

	return name === undefined ? null : (
		<p className={styles["posted"]} data-archived-line="">
			<ArchiveIcon /> {names.length === 1 ? t("archivedThread", name) : t("archivedThreads", names.length)}
		</p>
	);
}

function ToldLine({ call }: { readonly call: ItemCall }): ReactNode {
	const { t } = useMessages(messages);
	const told = call.subject?.["did"] as Told | undefined;

	return told === undefined ? null : (
		<p className={styles["posted"]} data-told-line="">
			<CheckIcon /> {t(told.broughtBack ? "broughtBack" : "gaveMore", told.name)}
		</p>
	);
}
