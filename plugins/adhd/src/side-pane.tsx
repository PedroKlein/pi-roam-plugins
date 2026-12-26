// The side chat's tab: its transcript, or how to start one, over a message box of its own.
import { Button, SegmentedControl } from "@earendil-works/elanor-react";
import { type Context, type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ConversationChoice, type SendPart } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	Composer,
	type ComposerHandle,
	type SendHow,
	type SidePartProps,
	Transcript,
	TranscriptColumn,
	TranscriptDock,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { SideChat, StartWith } from "../contract.ts";
import { messages } from "../messages.ts";
import { SideChatContext } from "./answer-foot.tsx";
import { type ChatsHere, isAnswered, isNew, useChatsHere } from "./chats-here.ts";
import { toChat, toSide } from "./mailbox.ts";
import { useNotesHere } from "./notes-here.ts";
import type { Spot } from "./pane-spot.ts";
import styles from "./side.module.css";

const NOTHING = [] as const;
const MODEL = ["model"] as const;
const VIEW = ["view"] as const;
const SLOTS = ["attach", "suggestions"] as const;
const QUESTIONS = ["doing", "approach", "check"] as const;

/** The side chat's tab. */
export function SideChatPane({ session, route }: SidePartProps<Spot>): ReactNode {
	const { t } = useMessages(messages);
	const here = useChatsHere(session);
	const main = useMainConversation(session);

	if (here === undefined || main.kind !== "ready") {
		return null;
	}

	const chat = here.chats.find(({ conversation }) => conversation === route.value);

	if (route.value !== "new" && chat === undefined) {
		return (
			<div className={styles["gone"]}>
				<p>{t("gone")}</p>
				<Button
					hierarchy="secondary"
					onClick={() => {
						route.replace("new");
					}}
				>
					{t("newSideChat")}
				</Button>
			</div>
		);
	}

	return (
		<Chat
			chat={chat}
			here={here}
			key={route.value}
			main={main.main}
			onNew={() => {
				route.go("new");
			}}
			onStarted={route.replace}
			session={session}
		/>
	);
}

interface ChatProps {
	readonly session: SessionId;
	readonly main: ConversationKey;
	readonly here: ChatsHere;
	readonly chat: SideChat | undefined;
	readonly onNew: () => void;
	readonly onStarted: (conversation: ConversationKey) => void;
}

function Chat({ session, main, here: { send }, chat, onNew, onStarted }: ChatProps): ReactNode {
	const { t } = useMessages(messages);
	const composer = useRef<ComposerHandle>(null);
	const [startWith, setStartWith] = useState<StartWith>("chat");
	const starting = useAction();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run: see } = useAction();
	const conversation = chat?.conversation;
	const unseen = chat !== undefined && isNew(chat);

	const mainChoice = useHeld(ConversationChoice, { session, conversation: main }, MODEL);
	const model = mainChoice.kind === "ready" ? (mainChoice.held.data.model ?? null) : null;
	const offered = useSessionModels(session, "own");
	const models = offered.kind === "ready" ? offered.rows : undefined;

	useEffect(() => {
		if (unseen && conversation !== undefined) {
			void see(async (context) => send.see({ conversation }, context));
		}
	}, [unseen, conversation, send, see]);

	useEffect(
		() =>
			toSide.take(session, ({ passage }) => {
				if (passage === undefined) {
					composer.current?.insert("");
				} else {
					composer.current?.quote({ kind: "text", markdown: passage });
				}
			}),
		[session],
	);

	const ask = async (parts: readonly SendPart[], how: Pick<SendHow, "whenBusy">, context: Context): Promise<void> => {
		const to = conversation === undefined ? { startWith } : { conversation };

		const asked = await send.ask({ to, parts: [...parts], whenBusy: how.whenBusy, requestId: uuidv7() }, context);

		if (conversation === undefined) {
			onStarted(asked.conversation);
		}
	};

	const where = useMemo(
		() => ({ workspace: session, session, conversation: conversation ?? main }),
		[session, conversation, main],
	);

	const footer = useMemo(
		() => (
			<div className={styles["footer"]}>
				<ModelPicker models={models} value={model} variant="ghost" />
				<span className={styles["quiet"]} title={t("onlyReadsHint")}>
					{t("onlyReads")}
				</span>
				{conversation === undefined ? null : (
					<Button className={styles["footerButton"]} density="compact" hierarchy="tertiary" onClick={onNew}>
						{t("newSideChat")}
					</Button>
				)}
			</div>
		),
		[models, model, conversation, onNew, t],
	);

	const [stop, setStop] = useState<(context: Context) => Promise<unknown>>();

	return (
		<SideChatContext value={conversation === undefined ? undefined : { session, conversation, send }}>
			<AttachDrop to={composer}>
				<div className={styles["pane"]} data-side-chat={conversation ?? "new"}>
					{conversation === undefined ? (
						<TranscriptColumn>
							<div className={styles["start"]}>
								<h2>{t("empty")}</h2>
								<div className={styles["questions"]}>
									{QUESTIONS.map((question) => (
										<button
											disabled={starting.pending}
											key={question}
											onClick={() =>
												void starting.run(async (context) =>
													ask([t(question)], { whenBusy: "followUp" }, context),
												)
											}
											type="button"
										>
											{t(question)}
										</button>
									))}
								</div>
								<ErrorLine text={starting.error} />
								<span className={styles["quiet"]}>{t("startWith")}</span>
								<SegmentedControl.Root<StartWith>
									aria-label={t("startWith")}
									className={styles["modes"]}
									onValueChange={([next]) => {
										if (next !== undefined) {
											setStartWith(next);
										}
									}}
									value={[startWith]}
								>
									<SegmentedControl.Item value="chat">{t("thisChat")}</SegmentedControl.Item>
									<SegmentedControl.Item value="nothing">{t("nothing")}</SegmentedControl.Item>
								</SegmentedControl.Root>
								<p className={styles["quiet"]}>{t("startHint")}</p>
							</div>
						</TranscriptColumn>
					) : (
						<>
							<Transcript conversation={conversation} session={session} />
							<Working conversation={conversation} onStop={setStop} session={session} />
						</>
					)}
					<TranscriptDock>
						{chat === undefined || !isAnswered(chat) ? null : (
							<WholeChat conversation={chat.conversation} send={send} session={session} />
						)}
						<Composer
							draft={`${session}/side/${conversation ?? "new"}`}
							footer={footer}
							placeholder={t("ask")}
							ref={composer}
							send={ask}
							slots={SLOTS}
							stop={stop}
							where={where}
						/>
					</TranscriptDock>
				</div>
			</AttachDrop>
		</SideChatContext>
	);
}

/** What can be done with the side chat as a whole once it answered. */
function WholeChat(props: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly send: ChatsHere["send"];
}): ReactNode {
	const { session, conversation, send } = props;
	const { t } = useMessages(messages);
	const writing = useAction();
	const notes = useNotesHere(session);
	const links = useLinks();
	const narrow = useNarrowViewport();

	const summarize = async (to: "chat" | "note") => {
		const done = await writing.run(async (context) => {
			const summary = await send.summary({ conversation }, context);

			if ("error" in summary) {
				throw new Error(summary.error);
			}

			if (to === "note") {
				await notes?.send.keep({ whom: "me", parts: [summary.text] }, context);
			}

			return summary.text;
		});

		if (done.kind === "done" && to === "chat") {
			toChat.give(session, { id: uuidv7(), markdown: done.value });
			if (narrow) {
				links.open({ kind: "workspace", workspace: session });
			}
		}
	};

	return (
		<>
			<ErrorLine text={writing.error} />
			<div className={styles["whole"]}>
				<span className={styles["quiet"]}>{t("wholeSideChat")}</span>
				<Button
					data-side-summary=""
					density="compact"
					hierarchy="secondary"
					onClick={() => void summarize("chat")}
					pending={writing.pending}
				>
					{t("summaryInChat")}
				</Button>
				<Button
					data-side-summary-note=""
					density="compact"
					disabled={notes === undefined}
					hierarchy="secondary"
					onClick={() => void summarize("note")}
					pending={writing.pending}
				>
					{t("summaryAsNote")}
				</Button>
			</div>
		</>
	);
}

/** Tells how to stop the side chat while it answers. */
function Working(props: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly onStop: (stop: (() => (context: Context) => Promise<unknown>) | undefined) => void;
}): null {
	const { session, conversation, onStop } = props;
	const access = useHeld(AgentConversation, { session, conversation }, NOTHING);
	const abort = access.kind === "ready" ? access.held.can.stop?.abort : undefined;
	const feed = useHeld(AgentConversation, { session, conversation }, VIEW);
	const view = feed.kind === "ready" ? (feed.held.data.view as WithLive | null) : null;
	const busy = view?.docs?.["pi.live"]?.run !== undefined;

	useEffect(() => {
		onStop(busy && abort !== undefined ? () => abort : undefined);
	}, [busy, abort, onStop]);

	return null;
}

interface WithLive {
	readonly docs?: { readonly "pi.live"?: { readonly run?: unknown } };
}
