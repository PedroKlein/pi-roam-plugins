// A script's step in the pane: how many of its parts are done, a row for each subagent at work or failed, and the rest
// folded, with the rounds before.
import { Button } from "@earendil-works/elanor-react";
import type { EpochMs, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { TimeAgo, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import type { Part, Step } from "../contract.ts";
import { useMeHere } from "./me.ts";
import styles from "./plan.module.css";
import { StepIcon } from "./step-icon.tsx";
import { isOpen, partsOf, wishFor } from "./steps.ts";
import { countsOf, useWords } from "./words.ts";

interface StepPartsProps {
	readonly step: Step;
	readonly steps: readonly Step[];
	/** The session whose subagents work on it; none where the plan is shared by several. */
	readonly session: SessionId | undefined;
}

export function StepParts({ step, steps, session }: StepPartsProps): ReactNode {
	const t = useWords();
	const me = useMeHere();
	const parts = partsOf(step);
	const told = parts.filter((part) => part.status === "stuck" || (isOpen(part) && part.status === "doing"));
	const rest = parts.filter((part) => !told.includes(part));
	const wish = wishFor(step, steps);

	const earlier = Map.groupBy(
		(step.parts ?? []).filter((part) => !parts.includes(part)),
		({ round }) => round,
	);

	const counts = countsOf(step);
	const missing = counts.all - parts.length;

	const restWords = [
		...(counts.done === 0 ? [] : [t("partsDone", counts.done)]),
		...(counts.toGo === 0 ? [] : [t("partsToGo", counts.toGo)]),
	];

	return (
		<div className={styles["parts"]} data-plan-parts={step.id}>
			{wish === undefined ? null : (
				<dl className={styles["facts"]}>
					<div className={styles["fact"]}>
						<dt>{wish.by === undefined ? t("you") : me.name(wish.by)}</dt>
						<dd>{wish.text}</dd>
					</div>
				</dl>
			)}
			{counts.all === 1 ? null : <Meter {...counts} />}
			<PartList parts={told} session={session} />
			{step.status === "stuck" && counts.failed > 0 ? (
				<span className={styles["quiet"]}>{t("triesAgain", counts.failed)}</span>
			) : null}
			{rest.length + missing === 0 ? null : (
				<Fold
					label={t(
						"showParts",
						restWords.reduce((first, second) => t("and", first, second)),
					)}
				>
					<PartList parts={rest} session={session} />
					{missing === 0 ? null : <span className={styles["quiet"]}>{t("partsToGo", missing)}</span>}
				</Fold>
			)}
			{[...earlier].map(([round, before]) => (
				<Fold
					key={round}
					label={t("showRound", round, t("partsDone", before.filter(({ status }) => status === "done").length))}
				>
					<PartList parts={before} session={session} />
				</Fold>
			))}
		</div>
	);
}

function Meter({ done, atWork, failed, toGo }: ReturnType<typeof countsOf>): ReactNode {
	return (
		<div aria-hidden="true" className={styles["meter"]}>
			{Object.entries({ done, atWork, failed, toGo }).map(([kind, count]) =>
				count === 0 ? null : <span data-kind={kind} key={kind} style={{ flexGrow: count }} />,
			)}
		</div>
	);
}

function Fold({ label, children }: { readonly label: string; readonly children: ReactNode }): ReactNode {
	const t = useWords();
	const [open, setOpen] = useState(false);

	return (
		<>
			{open ? children : null}
			<button
				aria-expanded={open}
				className={styles["fold"]}
				onClick={() => {
					setOpen(!open);
				}}
				type="button"
			>
				{open ? t("hideParts") : label}
			</button>
		</>
	);
}

interface PartListProps {
	readonly parts: readonly Part[];
	readonly session: SessionId | undefined;
}

function PartList({ parts, session }: PartListProps): ReactNode {
	if (parts.length === 0) {
		return null;
	}

	return (
		<ul className={styles["partList"]}>
			{parts.map((part) => (
				<PartRow key={part.call} part={part} session={session} />
			))}
		</ul>
	);
}

function PartRow({ part, session }: { readonly part: Part; readonly session: SessionId | undefined }): ReactNode {
	const t = useWords();
	const { name, status, note, startedAt } = part;
	const silent = { todo: undefined, doing: t("justStarted"), stuck: t("noAnswer"), done: undefined }[status];
	const words = note ?? silent;
	const working = status === "doing" && isOpen(part);

	return (
		<li className={styles["part"]} data-plan-part={name} data-status={status}>
			<StepIcon status={status} />
			<span className={styles["partWords"]}>
				{working && session !== undefined ? <OpenPart part={part} plain session={session} /> : <span>{name}</span>}
				{words === undefined ? null : <span className={styles["quiet"]}>{words}</span>}
			</span>
			{working && startedAt !== undefined ? <TimeAgo at={startedAt as EpochMs} className={styles["quiet"]} /> : null}
			{working || session === undefined ? null : <OpenPart part={part} session={session} />}
		</li>
	);
}

interface OpenPartProps {
	readonly part: Part;
	readonly session: SessionId;
	/** The part's name is what is pressed. */
	readonly plain?: boolean;
}

function OpenPart({ part, session, plain = false }: OpenPartProps): ReactNode {
	const t = useWords();
	const conversation = useSubagent(session, part.agent);
	const openConversation = useOpenConversation();

	if (conversation === undefined || openConversation === undefined) {
		return plain ? <span>{part.name}</span> : null;
	}

	const label = `${t("open")} ${part.name}`;

	const open = () => {
		openConversation(conversation);
	};

	return plain ? (
		<button aria-label={label} className={styles["partName"]} onClick={open} type="button">
			{part.name}
		</button>
	) : (
		<Button aria-label={label} className={styles["small"]} density="compact" hierarchy="tertiary" onClick={open}>
			{t("open")}
		</Button>
	);
}

/** The conversation of the subagent called `name`, also once it is archived. */
function useSubagent(session: SessionId, name: string): ConversationKey | undefined {
	const agent = useSessionAgent(session, ["subagents", "archivedSubagents"]);

	if (agent.kind !== "ready") {
		return undefined;
	}

	const { subagents, archivedSubagents } = agent.held.data;

	return [...subagents.rows, ...archivedSubagents.rows].find((row) => row.name === name)?.conversation;
}
