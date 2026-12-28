// What the conversation keeps of the agents' calls: a line for a repo added, a search and a note.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { AddIcon, EditIcon, SearchIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { ReadsKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { identityOf, shortName } from "./identity.ts";
import styles from "./repos.module.css";

export function reposToolCards(self: FacetSelf): void {
	const name = (verb: string): string => agentTool(ReadsKind.name, verb);

	const words = (done: ReturnType<typeof messages.message>, running: ReturnType<typeof messages.message>) => ({
		describe: () => ({ kind: "tool", verb: done }) as const,
		running: () => ({ kind: "tool", verb: running }) as const,
	});

	toolCard(self, name("add"), {
		...words(messages.message("cardAdded"), messages.message("cardAdding")),
		standalone: true,
		item: Added,
	});

	toolCard(self, name("search"), {
		...words(messages.message("cardSearched"), messages.message("cardSearching")),
		standalone: true,
		item: Searched,
	});

	toolCard(self, name("note"), {
		...words(messages.message("cardNoted"), messages.message("cardNoting")),
		standalone: true,
		item: Noted,
	});

	toolCard(self, name("notes"), words(messages.message("cardNotes"), messages.message("cardReadingNotes")));
	toolCard(self, name("remove"), words(messages.message("cardRemoved"), messages.message("cardRemoving")));
}

interface CardProps {
	readonly call: ItemCall;
}

function Added({ call }: CardProps): ReactNode {
	const { t } = useMessages(messages);
	const { repo, version, by, reason } = factsOf(call);

	return repo === undefined ? null : (
		<Line icon={<AddIcon />} below={reason}>
			{t("addedPrefix")} <strong>{nameOf(repo)}</strong>
			{version === undefined ? null : t("addedVersion", version)}
			{by === undefined ? null : (
				<>
					{" "}
					{t("addedTo")} <strong>{nameOf(by)}</strong> {t("addedReads")}
				</>
			)}
		</Line>
	);
}

function Searched({ call }: CardProps): ReactNode {
	const { t } = useMessages(messages);
	const { repo, text } = factsOf(call);

	return repo === undefined || text === undefined ? null : (
		<Line icon={<SearchIcon />}>
			{t("searched")} <strong>{nameOf(repo)}</strong> {t("searchedFor", text)}
		</Line>
	);
}

function Noted({ call }: CardProps): ReactNode {
	const { t } = useMessages(messages);
	const { repo, text } = factsOf(call);

	return repo === undefined ? null : (
		<Line icon={<EditIcon />} below={text}>
			{t("savedNote")} <strong>{nameOf(repo)}</strong>
		</Line>
	);
}

function Line({
	icon,
	below,
	children,
}: {
	readonly icon: ReactNode;
	readonly below?: string | undefined;
	readonly children: ReactNode;
}): ReactNode {
	return (
		<div className={styles["moment"]} data-repos-moment="">
			{icon}
			<div className={styles["grow"]}>
				{children}
				{below === undefined ? null : <div className={styles["quiet"]}>{below}</div>}
			</div>
		</div>
	);
}

type Facts = Readonly<Record<"repo" | "version" | "by" | "reason" | "text", string | undefined>>;

/** What the call was about: what its tool kept, else its arguments while its script still runs. */
function factsOf({ subject, args }: ItemCall): Facts {
	const facts = subject ?? (args.kind === "object" ? args.value : {});

	const text = (key: string): string | undefined => {
		const value = facts[key];

		return typeof value === "string" ? value : undefined;
	};

	return { repo: text("repo"), version: text("version"), by: text("by"), reason: text("reason"), text: text("text") };
}

function nameOf(repo: string): string {
	return shortName(identityOf(repo) ?? repo);
}
