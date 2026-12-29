// The tree beside the chat: every message of every branch, and what a person does from one.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, SearchField } from "@earendil-works/pi-roam/v1/web";
import { useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import type { Found } from "../contract.ts";
import { type ChatTree, useChatTree } from "./chat-tree.ts";
import { Compare } from "./compare.tsx";
import { useFound } from "./found.ts";
import { HiddenList } from "./hidden-list.tsx";
import styles from "./tree.module.css";
import type { Row } from "./tree.ts";
import { TreeRow } from "./tree-row.tsx";
import { useWords } from "./words.ts";

interface TreePaneViewProps {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

/** What outlasts the pane, which Roam makes anew each time the chat moves. */
const folds = new Set<SessionId>();
const leaving = new Map<SessionId, ConversationKey>();

export function TreePaneView({ session, conversation }: TreePaneViewProps): ReactNode {
	const chat = useChatTree(session);
	const openConversation = useOpenConversation();

	// On a phone the tree covers the chat.
	useEffect(() => {
		const left = leaving.get(session);

		if (left !== undefined && left !== conversation) {
			leaving.delete(session);
			openConversation?.(conversation);
		}
	}, [session, conversation, openConversation]);

	return chat === undefined ? null : <Pane chat={chat} />;
}

function Pane({ chat }: { readonly chat: ChatTree }): ReactNode {
	const t = useWords();
	const [query, setQuery] = useState("");
	const [folded, setFolded] = useState(folds.has(chat.session));
	const [place, setPlace] = useState<Place>("inAll");
	const [compared, setCompared] = useState<ConversationKey>();
	const { rows, messages, branches } = chat.tree;
	const words = query.trim();
	const { found, error } = useFound(chat, words);

	if (messages === 0) {
		return (
			<div className={styles["pane"]} data-tree="">
				<p className={styles["quiet"]}>{t("empty")}</p>
			</div>
		);
	}

	const finds = ({ node: { turn }, name = "", onPath }: Row) => {
		const hit = turn === undefined ? undefined : found.get(turn.entry);

		switch (place) {
			case "inAll":
				return hit !== undefined || name.toLowerCase().includes(words.toLowerCase());
			case "inMessages":
				return hit?.message !== undefined;
			case "inAnswers":
				return hit?.answer !== undefined;
			case "inBranch":
				return hit !== undefined && onPath;
		}
	};

	const shown = words === "" ? rows.filter(({ onPath }) => onPath || !folded) : rows.filter(finds);

	const leave = (leaves: boolean) => {
		if (leaves) {
			leaving.set(chat.session, chat.main);
		} else {
			leaving.delete(chat.session);
		}
	};

	return (
		<div className={styles["pane"]} data-tree="">
			<SearchField autoFocus={false} onChange={setQuery} placeholder={t("search")} value={query} />
			{words === "" ? null : (
				<fieldset aria-label={t("searchIn")} className={styles["places"]}>
					{PLACES.map((each) => (
						<button
							aria-pressed={each === place}
							key={each}
							onClick={() => {
								setPlace(each);
							}}
							type="button"
						>
							{t(each)}
						</button>
					))}
				</fieldset>
			)}
			<div className={styles["head"]}>
				<span className={styles["quiet"]}>
					{words === ""
						? t("counts", messages, branches)
						: t("found", shown.length, new Set(shown.map(({ node }) => node.branch)).size)}
				</span>
				{branches > 1 && words === "" ? (
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							setFolded(!folded);
							folds[folded ? "delete" : "add"](chat.session);
						}}
					>
						{folded ? t("showOthers") : t("foldOthers")}
					</Button>
				) : null}
			</div>
			{error === undefined ? null : <ErrorLine text={error} />}
			{shown.length === 0 ? <p className={styles["quiet"]}>{t("nothingFound")}</p> : null}
			<ul className={styles["rows"]}>
				{shown.map((row) => (
					<TreeRow
						chat={chat}
						found={foundIn(row.node.turn === undefined ? undefined : found.get(row.node.turn.entry), place)}
						onCompare={() => {
							setCompared(row.node.branch.conversation);
						}}
						onLeave={leave}
						key={row.node.turn?.entry ?? "new"}
						lines={words === "" ? lanesOf(rows) : undefined}
						row={folded ? { ...row, passing: [] } : row}
						showsOthers={folded && words === ""}
					/>
				))}
			</ul>
			{words === "" ? <HiddenList chat={chat} /> : null}
			{compared === undefined || chat.move === undefined ? null : (
				<Compare
					chat={chat}
					move={chat.move}
					onClose={() => {
						setCompared(undefined);
					}}
					onLeave={leave}
					with={compared}
				/>
			)}
		</div>
	);
}

type Place = "inAll" | "inMessages" | "inAnswers" | "inBranch";

const PLACES: readonly Place[] = ["inAll", "inMessages", "inAnswers", "inBranch"];

const lanesOf = (rows: readonly Row[]): number => Math.max(...rows.map(({ lane }) => lane)) + 1;

/** What to show of a hit where only messages are searched: not the answer. */
function foundIn(hit: Found | undefined, place: Place): Found | undefined {
	return hit?.message === undefined || place !== "inMessages" ? hit : { turn: hit.turn, message: hit.message };
}
