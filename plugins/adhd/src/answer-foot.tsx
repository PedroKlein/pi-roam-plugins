// The row under a side chat's answer: put it in the main chat's message, keep it as a note, or start a session from it.
// Every other transcript keeps the row it had.
import { Button } from "@earendil-works/elanor-react";
import type { Context, SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	AddIcon,
	KeepIcon,
	plugin,
	ReplyIcon,
	useAction,
	useComponent,
	useLinks,
	useMessages,
	useNarrowViewport,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import type { AnswerFootProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, type ReactNode, use, useCallback, useState } from "react";
import { messages } from "../messages.ts";
import type { ChatsHere } from "./chats-here.ts";
import { toChat } from "./mailbox.ts";
import { useNotesHere } from "./notes-here.ts";
import styles from "./side.module.css";
import { StartSession } from "./start-session.tsx";

/** The Tree plugin's row. Pi draws only one replacement of its own, so this one hands over where it has nothing to add. */
const TreeAnswerFoot = plugin("pedroklein.tree").component<AnswerFootProps>("answer-foot");

interface Here {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly send: ChatsHere["send"];
}

/** The side chat around a transcript; none in every other one. */
export const SideChatContext = createContext<Here | undefined>(undefined);

/** The row under an answer, with a side chat's ways out of it. */
export function AnswerFoot(props: AnswerFootProps): ReactNode {
	const here = use(SideChatContext);
	const hasTree = useComponent(TreeAnswerFoot) !== undefined;
	const { BuiltIn } = props;

	if (here !== undefined) {
		return <BuiltIn {...props} quoteButton={<Ways answer={props.answer} here={here} />} timeNode={null} />;
	}

	return hasTree ? <TreeAnswerFoot {...props} /> : <BuiltIn {...props} />;
}

function Ways({ answer, here }: { readonly answer: AnswerFootProps["answer"]; readonly here: Here }): ReactNode {
	const { t } = useMessages(messages);
	const sheet = useSheet();

	const close = () => {
		sheet.close();
	};

	const links = useLinks();
	const narrow = useNarrowViewport();
	const notes = useNotesHere(here.session);
	const keeping = useAction();
	const [kept, setKept] = useState(false);
	const { conversation, send } = here;
	const { markdown } = answer;

	const writeBrief = useCallback(
		async (context: Context) => send.brief({ conversation, answer: markdown }, context),
		[send, conversation, markdown],
	);

	const keep = async () => {
		const done = await keeping.run(async (context) => notes?.send.keep({ whom: "me", parts: [markdown] }, context));
		setKept(done.kind === "done");
	};

	return (
		<span className={styles["ways"]}>
			<Button
				className={styles["way"]}
				data-side-use=""
				density="compact"
				hierarchy="tertiary"
				iconStart={<ReplyIcon />}
				onClick={() => {
					toChat.give(here.session, { id: answer.key, markdown: answer.markdown });
					if (narrow) {
						links.open({ kind: "workspace", workspace: here.session });
					}
				}}
			>
				{t("useInChat")}
			</Button>
			<Button
				className={styles["way"]}
				data-side-keep=""
				density="compact"
				disabled={kept || notes === undefined}
				hierarchy="tertiary"
				iconStart={<KeepIcon />}
				onClick={() => void keep()}
				pending={keeping.pending}
			>
				{t(kept ? "kept" : "keep")}
			</Button>
			<Button
				className={styles["way"]}
				data-side-start=""
				density="compact"
				hierarchy="tertiary"
				iconStart={<AddIcon />}
				onClick={() => {
					sheet.open("start");
				}}
			>
				{t("startSession")}
			</Button>
			{sheet.isOpen("start") ? <StartSession first={writeBrief} onClose={close} session={here.session} /> : null}
		</span>
	);
}
