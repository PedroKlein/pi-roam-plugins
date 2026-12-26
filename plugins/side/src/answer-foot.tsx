// The row under a side chat's answer: put it in the main chat's message, or start a session from it. Every other
// transcript keeps Pi's own row.
import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ErrorLine,
	ReplyIcon,
	SheetFrame,
	useAction,
	useHost,
	useLinks,
	useMessages,
	useNarrowViewport,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { AnswerFootProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, type ReactNode, use, useEffect, useState } from "react";
import { messages } from "../messages.ts";
import type { ChatsHere } from "./chats-here.ts";
import { toChat } from "./mailbox.ts";
import styles from "./side.module.css";

interface Here {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly send: ChatsHere["send"];
}

/** The side chat around a transcript; none in every other one. */
export const SideChatContext = createContext<Here | undefined>(undefined);

/** The row under an answer, with a side chat's two ways out of it. */
export function AnswerFoot(props: AnswerFootProps): ReactNode {
	const here = use(SideChatContext);
	const { BuiltIn } = props;

	return here === undefined ? (
		<BuiltIn {...props} />
	) : (
		<BuiltIn {...props} quoteButton={<Ways answer={props.answer} here={here} />} timeNode={null} />
	);
}

function Ways({ answer, here }: { readonly answer: AnswerFootProps["answer"]; readonly here: Here }): ReactNode {
	const { t } = useMessages(messages);
	const sheet = useSheet();

	const close = () => {
		sheet.close();
	};

	const links = useLinks();
	const narrow = useNarrowViewport();

	return (
		<>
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
			{sheet.isOpen("start") ? <StartSession answer={answer.markdown} here={here} onClose={close} /> : null}
		</>
	);
}

const INFO = ["info"] as const;
const NOTHING = [] as const;

function StartSession(props: {
	readonly here: Here;
	readonly answer: string;
	readonly onClose: () => void;
}): ReactNode {
	const { answer, here, onClose } = props;
	const { session, conversation, send } = here;
	const { t } = useMessages(messages);
	const [brief, setBrief] = useState<string>();
	const [problem, setProblem] = useState<string>();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run: write } = useAction();
	const starting = useAction();
	const host = useHost();
	const links = useLinks();
	const own = useWorkspace(session, INFO);
	const parent = own.kind === "ready" ? own.held.data.info.parent : undefined;
	const place = useWorkspace(parent ?? undefined, NOTHING);
	const make = place.kind === "ready" ? place.held.can.make : undefined;

	useEffect(() => {
		void write(async (context) => send.brief({ conversation, answer }, context)).then((written) => {
			if (written.kind !== "done") {
				setProblem(written.kind === "failed" ? written.error : undefined);
				setBrief("");
			} else if ("error" in written.value) {
				setProblem(written.value.error);
				setBrief("");
			} else {
				setBrief(written.value.text);
			}
		});
	}, [write, send, conversation, answer]);

	const start = async () => {
		const made = await starting.run(async (context) => {
			if (make === undefined || brief === undefined) {
				throw new Error(t("cantStart"));
			}

			const input = { nameFromFirstMessage: true };
			const args = { kind: SessionWorkspace.name, name: t("sessionName"), input };
			const { workspace } = await make.makeWorkspace(args, context);

			await host.root(async (ctx) => {
				const chat = await ctx.get(AgentConversation, { session: sessionOf(workspace), conversation: ROOT_MAIN });
				await withTicks(chat, "send")?.submit({ parts: [brief], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);

			return workspace;
		});

		if (made.kind === "done") {
			onClose();
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<SheetFrame onClose={onClose} title={t("startSession")}>
			<Stack align="stretch" gap="medium">
				<p className={styles["quiet"]}>{t("startSessionHint")}</p>
				<TextArea
					aria-label={t("brief")}
					data-side-brief={brief === undefined ? "writing" : "ready"}
					disabled={brief === undefined}
					onValueChange={setBrief}
					placeholder={brief === undefined ? t("writingBrief") : t("brief")}
					rows={10}
					value={brief ?? ""}
				/>
				<ErrorLine text={problem ?? starting.error} />
				<div className={styles["actions"]}>
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
					<Button
						data-side-go=""
						disabled={(brief ?? "").trim() === ""}
						hierarchy="primary"
						onClick={() => void start()}
						pending={starting.pending}
					>
						{t("start")}
					</Button>
				</div>
			</Stack>
		</SheetFrame>
	);
}
