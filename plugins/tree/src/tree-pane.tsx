// The tree beside the chat: every message of every branch, and what a person does from one.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { SearchField } from "@earendil-works/pi-roam/v1/web";
import { useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import { type ChatTree, useChatTree } from "./chat-tree.ts";
import styles from "./tree.module.css";
import type { Row } from "./tree.ts";
import { TreeRow } from "./tree-row.tsx";
import { saidBy, useWords } from "./words.ts";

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
	const { rows, messages, branches } = chat.tree;

	if (messages === 0) {
		return (
			<div className={styles["pane"]} data-tree="">
				<p className={styles["quiet"]}>{t("empty")}</p>
			</div>
		);
	}

	const words = query.trim().toLowerCase();
	const finds = ({ node, name = "" }: Row) => `${saidBy(node, t)} ${name}`.toLowerCase().includes(words);
	const shown = words === "" ? rows.filter(({ onPath }) => onPath || !folded) : rows.filter(finds);

	return (
		<div className={styles["pane"]} data-tree="">
			<SearchField autoFocus={false} onChange={setQuery} placeholder={t("search")} value={query} />
			<div className={styles["head"]}>
				<span className={styles["quiet"]}>{t("counts", messages, branches)}</span>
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
			{shown.length === 0 ? <p className={styles["quiet"]}>{t("nothingFound")}</p> : null}
			<ul className={styles["rows"]}>
				{shown.map((row) => (
					<TreeRow
						chat={chat}
						onLeave={(leaves) => {
							if (leaves) {
								leaving.set(chat.session, chat.main);
							} else {
								leaving.delete(chat.session);
							}
						}}
						key={row.node.turn?.entry ?? "new"}
						lines={words === "" ? lanesOf(rows) : undefined}
						row={folded ? { ...row, passing: [] } : row}
						showsOthers={folded && words === ""}
					/>
				))}
			</ul>
		</div>
	);
}

const lanesOf = (rows: readonly Row[]): number => Math.max(...rows.map(({ lane }) => lane)) + 1;
