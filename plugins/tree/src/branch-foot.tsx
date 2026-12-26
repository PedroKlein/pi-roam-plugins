// Under an answer in the chat: a branch from there, and the ways that part there.
import { IconButton } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ChevronLeftIcon, ChevronRightIcon, useAction, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { AnswerFootProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { type ChatTree, isSent, type Move, type SentNode, useChatTree } from "./chat-tree.ts";
import { BranchIcon } from "./icons.tsx";
import styles from "./tree.module.css";
import type { Node } from "./tree.ts";
import { useWords } from "./words.ts";

const INFO = ["info"] as const;

/** The foot of an answer, which isn't told its session: it is the one the page shows. */
export function BranchFoot(props: AnswerFootProps): ReactNode {
	const { BuiltIn } = props;
	const route = useRoute();
	const shown = route.kind === "target" ? route.target.workspace : undefined;
	const hold = useWorkspace(shown, INFO);
	const isSession = hold.kind === "ready" && hold.held.data.info.kind === SessionWorkspace.name;

	return isSession && shown !== undefined ? <Foot {...props} session={sessionOf(shown)} /> : <BuiltIn {...props} />;
}

function Foot({ session, ...props }: AnswerFootProps & { readonly session: SessionId }): ReactNode {
	const { BuiltIn, time } = props;
	const chat = useChatTree(session);
	const answered = time === null ? undefined : Date.parse(time.dateTime);
	const node = chat?.tree.path.filter(isSent).find(({ turn }) => turn.answeredAt === answered);

	return chat?.move === undefined || node === undefined || answered === undefined ? (
		<BuiltIn {...props} />
	) : (
		<Ways {...props} chat={chat} move={chat.move} node={node} />
	);
}

interface WaysProps extends AnswerFootProps {
	readonly chat: ChatTree;
	readonly node: SentNode;
	readonly move: Move;
}

function Ways({ chat, node, move, ...props }: WaysProps): ReactNode {
	const { BuiltIn, quoteButton } = props;
	const t = useWords();
	const action = useAction(chat.held);
	const { path } = chat.tree;
	const ways = node.after;
	const at = ways.findIndex((way) => path.includes(way));
	const startsHere = ways.some(({ turn }) => turn === undefined);

	const go = (way: Node | undefined): (() => void) | undefined =>
		way === undefined || action.pending
			? undefined
			: () => void action.run(async (context) => move.to(way.branch.conversation, context));

	return (
		<div className={styles["foot"]}>
			<BuiltIn
				{...props}
				quoteButton={
					<>
						{quoteButton}
						<IconButton
							aria-label={t("branchHere")}
							data-tree-branch=""
							disabled={startsHere || action.pending}
							onClick={() => void action.run(async (context) => move.after(node, context))}
							title={t("branchHere")}
						>
							<BranchIcon />
						</IconButton>
					</>
				}
			/>
			{ways.length > (at === -1 ? 0 : 1) ? (
				<span className={styles["ways"]} data-tree-ways="">
					<Arrow Icon={ChevronLeftIcon} label={t("previousBranch")} onPress={go(ways[at - 1])} />
					{wayWords(ways, at, t)}
					<Arrow Icon={ChevronRightIcon} label={t("nextBranch")} onPress={go(ways[at + 1])} />
				</span>
			) : null}
		</div>
	);
}

function wayWords(ways: readonly Node[], at: number, t: ReturnType<typeof useWords>): string {
	const way = ways[at];

	if (way === undefined) {
		return t("branchesHere", ways.length);
	}

	return way.turn === undefined ? t("newBranch") : t("place", at + 1, ways.length);
}

function Arrow({
	Icon,
	label,
	onPress,
}: {
	readonly Icon: typeof ChevronLeftIcon;
	readonly label: string;
	readonly onPress: (() => void) | undefined;
}): ReactNode {
	return (
		<IconButton aria-label={label} disabled={onPress === undefined} hierarchy="tertiary" onClick={onPress}>
			<Icon />
		</IconButton>
	);
}
