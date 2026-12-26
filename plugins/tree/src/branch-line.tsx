// Under the message box while the chat stands on a branch with no message yet: where it starts, the way back, and a
// summary of what was left. The words of a message sent again go into the box from here.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { CloseIcon, ErrorLine, Sentence, slot, useAction, useCommand } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState } from "react";
import { TreePane } from "../contract.web.ts";
import { type ChatTree, leftFor, type Move, takeWords, useChatTree } from "./chat-tree.ts";
import { OpenTree } from "./commands.ts";
import { BranchIcon } from "./icons.tsx";
import styles from "./tree.module.css";
import { treeOf } from "./tree.ts";
import { saidBy, useWords } from "./words.ts";

export function BranchLine({ where: { session, conversation }, ...box }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<SessionLine {...box} conversation={conversation} session={session} />
	);
}

interface LineProps extends Pick<ComposerButtonProps, "insert" | "focus"> {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

function SessionLine({ session, conversation, ...box }: LineProps): ReactNode {
	const chat = useChatTree(session);
	const side = useSessionSide();

	useCommand(
		OpenTree,
		side === undefined
			? undefined
			: () => {
					side.open(TreePane);
				},
	);

	return chat?.move !== undefined && chat.tree.isNew && chat.main === conversation ? (
		<NewBranch {...box} chat={chat} key={conversation} move={chat.move} />
	) : null;
}

interface NewBranchProps extends Pick<ComposerButtonProps, "insert" | "focus"> {
	readonly chat: ChatTree;
	readonly move: Move;
}

function NewBranch({ chat, move, insert, focus }: NewBranchProps): ReactNode {
	const t = useWords();
	const going = useAction(chat.held);
	const summary = useAction(chat.held);
	const [brought, setBrought] = useState(false);
	const { session, main, branches, tree, held } = chat;
	const last = tree.path.at(-2);
	const left = leftFor(session, main)?.left ?? newestBeside(chat);

	useEffect(() => {
		const words = takeWords(session, main);

		if (words !== undefined) {
			insert(words);
			focus();
		}
	}, [session, main, insert, focus]);

	const leaves = left !== undefined && treeOf(branches, left).path.length > tree.path.length - 1;

	const bring = async () => {
		if (left !== undefined) {
			const { kind } = await summary.run(async (context) =>
				held.can.configure?.summarize({ left, to: main }, context),
			);

			setBrought(kind === "done");
		}
	};

	return (
		<div className={styles["new"]} data-tree-new="">
			<div className={styles["newLine"]}>
				<BranchIcon />
				<span>
					{last === undefined ? (
						t("newFromStart")
					) : (
						<Sentence slots={[<b key="message">{saidBy(last, t)}</b>]} text={t("newAfter", slot(0))} />
					)}
				</span>
				{left === undefined ? null : (
					<IconButton
						aria-label={t("stay")}
						data-tree-stay=""
						disabled={going.pending}
						hierarchy="tertiary"
						onClick={() => void going.run(async (context) => move.to(left, context))}
						title={t("stay")}
					>
						<CloseIcon />
					</IconButton>
				)}
			</div>
			{leaves && !brought ? (
				<div className={styles["bring"]}>
					<Button
						data-tree-summary=""
						density="compact"
						hierarchy="secondary"
						onClick={() => void bring()}
						pending={summary.pending}
					>
						{summary.pending ? t("writingSummary") : t("bringSummary")}
					</Button>
					<span className={styles["quiet"]}>{t("summaryHint")}</span>
				</div>
			) : null}
			{[going.error, summary.error].map((error) =>
				error === undefined ? null : <ErrorLine key={error} text={error} />,
			)}
		</div>
	);
}

/** Where someone else's new branch, or one from before a reload, most likely came from. */
function newestBeside({ branches, main }: ChatTree): ConversationKey | undefined {
	const from = branches.find(({ conversation }) => conversation === main)?.from?.conversation;

	return from ?? branches.findLast(({ turns }) => turns.length > 0)?.conversation;
}
