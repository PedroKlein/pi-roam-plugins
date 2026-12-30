// One message of the tree: the lines of the branches beside its words, and its menu.
import { ErrorLine, Menu, useAction, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Excerpt, Found } from "../contract.ts";
import { type ChatTree, isSent } from "./chat-tree.ts";
import { NameForm } from "./name-form.tsx";
import { SessionForm } from "./session-form.tsx";
import styles from "./tree.module.css";
import type { Row } from "./tree.ts";
import { type TurnAct, TurnMenu } from "./turn-menu.tsx";
import { saidBy, sentAt, useWords } from "./words.ts";

interface TreeRowProps {
	readonly chat: ChatTree;
	readonly row: Row;
	/** How many lanes the drawing has; `undefined` for a found message, which stands alone. */
	readonly lines: number | undefined;
	/** Whether to say how many branches are folded away here. */
	readonly showsOthers: boolean;
	/** What was found in the message and its answer. */
	readonly found: Found | undefined;
	readonly onCompare: () => void;
	/** The chat is about to leave where it stands, or stays after all. */
	readonly onLeave: (leaves: boolean) => void;
}

export function TreeRow({ chat, row, lines, showsOthers, found, onCompare, onLeave }: TreeRowProps): ReactNode {
	const t = useWords();
	const popup = usePopup();
	const action = useAction(chat.held);
	const [form, setForm] = useState<"name" | "session">();
	const { node, onPath, name, others } = row;
	const { branch, turn } = node;
	const { move } = chat;
	const here = chat.tree.path.at(-1) === node;
	const said = saidBy(node, t);
	const isLast = branch.turns.at(-1) === turn;

	const excerpt = found?.answer ?? found?.message;

	const line = (
		<>
			<Lines here={here} lanes={lines} row={row} />
			<span className={styles["said"]}>{said}</span>
			{showsOthers && others > 0 ? (
				<span aria-label={t("foldedLabel", others)} className={styles["tag"]} role="img">
					{t("folded", others)}
				</span>
			) : null}
			{name === undefined ? null : <span className={styles["tag"]}>{name}</span>}
			{branch.working && isLast && !here ? <span className={styles["tag"]}>{t("stillWorking")}</span> : null}
			{here ? <span className={styles["tag"]}>{t("youAreHere")}</span> : null}
			{turn === undefined ? null : <span className={styles["time"]}>{sentAt(turn.at, t)}</span>}
			{excerpt === undefined ? null : (
				<span className={styles["excerpt"]} data-tree-found="">
					{found?.answer === undefined ? null : <span className={styles["quiet"]}>{t("answered")} </span>}
					<Marked excerpt={excerpt} />
				</span>
			)}
		</>
	);

	const state = {
		"data-tree-row": turn?.entry ?? "new",
		"data-path": onPath,
		"data-here": here,
		"data-found": excerpt !== undefined,
	};

	if (!isSent(node) || move === undefined) {
		return (
			<li>
				<div aria-current={here ? "step" : undefined} className={styles["row"]} {...state}>
					{line}
				</div>
			</li>
		);
	}

	const act = async (chosen: TurnAct) => {
		if (chosen === "name" || chosen === "session") {
			setForm(chosen);

			return;
		}

		if (chosen === "compare") {
			onCompare();

			return;
		}

		if (chosen === "hide") {
			await action.run(async (context) =>
				chat.held.can.configure?.hide({ conversation: branch.conversation, hidden: true }, context),
			);

			return;
		}

		onLeave(true);

		const went = await action.run(async (context) =>
			chosen === "switch" ? move.to(branch.conversation, context) : move[chosen](node, context),
		);

		if (went.kind === "failed") {
			onLeave(false);
		}
	};

	const close = () => {
		setForm(undefined);
	};

	return (
		<li>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<button
							aria-current={here ? "step" : undefined}
							aria-label={t("messageMenu", said)}
							className={styles["row"]}
							disabled={action.pending}
							type="button"
							{...state}
						>
							{line}
						</button>
					}
				/>
				<TurnMenu
					acts={actsOf({
						byPerson: node.turn.byPerson,
						onBranch: branch.conversation === chat.main,
						onPath,
						isLast,
					})}
					onPick={(chosen) => void act(chosen)}
				/>
			</Menu.Root>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
			{form === "name" ? <NameForm branch={branch} chat={chat} onClose={close} /> : null}
			{form === "session" ? <SessionForm chat={chat} node={node} onClose={close} /> : null}
		</li>
	);
}

/** What a message offers. After the last answer of a branch there is nothing to part from: going there is enough. */
function actsOf({
	byPerson,
	onBranch,
	onPath,
	isLast,
}: {
	readonly byPerson: boolean;
	readonly onBranch: boolean;
	readonly onPath: boolean;
	readonly isLast: boolean;
}): readonly TurnAct[] {
	return [
		...(onBranch ? [] : (["switch"] as const)),
		...(byPerson ? (["before"] as const) : []),
		...(isLast ? [] : (["after"] as const)),
		...(onPath ? [] : (["compare"] as const)),
		"session",
		"name",
		...(onPath ? [] : (["hide"] as const)),
	];
}

function Marked({ excerpt: { before, match, after } }: { readonly excerpt: Excerpt }): ReactNode {
	return (
		<span>
			{before}
			<mark>{match}</mark>
			{after}
		</span>
	);
}

const LANE = 18;
const EDGE = 11;
const LANES_MAX = 6;

function Lines({
	row: { lane, leaves, up, down, passing, onPath, inMainTree },
	lanes,
	here,
}: {
	readonly row: Row;
	readonly lanes: number | undefined;
	readonly here: boolean;
}): ReactNode {
	const x = (at: number) => EDGE + Math.min(at, LANES_MAX - 1) * LANE;
	const dot = lanes === undefined ? EDGE : x(lane);

	return (
		<svg
			aria-hidden="true"
			className={styles["lines"]}
			data-path={onPath}
			style={{ inlineSize: x((lanes ?? 1) - 1) + EDGE + 4 }}
		>
			{lanes === undefined ? null : (
				<>
					{passing.map((at) => (
						<line data-main={at === 0 && inMainTree} key={at} x1={x(at)} x2={x(at)} y1="0" y2="100%" />
					))}
					{leaves === undefined ? null : <path d={`M${String(x(leaves))} 0v13q0 10 10 10H${String(dot)}`} />}
					{up ? <line data-main={onPath} x1={dot} x2={dot} y1="0" y2="50%" /> : null}
					{down ? <line data-main={onPath && !here} x1={dot} x2={dot} y1="50%" y2="100%" /> : null}
				</>
			)}
			<circle cx={dot} cy="50%" r={here ? 6 : 4.5} />
			{here ? <circle cx={dot} cy="50%" data-ring="" r="9.5" /> : null}
		</svg>
	);
}
