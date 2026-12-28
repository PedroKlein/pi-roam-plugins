// What a pet does in Pi for its person: it takes them somewhere, says what waits, and brings a message to start or pass
// on, which goes only when they press the button.
import { Button, TextArea } from "@earendil-works/elanor-react";
import {
	type EpochMs,
	MyMarks,
	PI_WORKSPACE,
	type RequestView,
	sessionOf,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	AgentConversation,
	ReadAt,
	ROOT_MAIN,
	type SessionSummary,
	SessionWorkspace,
} from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, useAction, useHost, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useId, useRef } from "react";
import type { Job } from "../contract.ts";
import { INBOX_SEGMENT } from "./around.ts";
import styles from "./pets.module.css";
import { isWorking } from "./runs.ts";
import { areAlike, type Spot, spotsFor } from "./spots.ts";
import { useWords } from "./words.ts";

const NOTHING = [] as const;
const LISTED = 6;
const MESSAGE_MAX = 4000;
const NEVER = 0 as EpochMs;
const BEFORE_ALL = 1;
const PI: Spot = { workspace: PI_WORKSPACE, name: "Pi", place: undefined, row: undefined };

/** What a pet's note shows instead of its chat. */
export type Shown =
	| { readonly kind: "there"; readonly to: Spot; readonly from: Spot | undefined; readonly say: string | undefined }
	| { readonly kind: "offer"; readonly to: Spot | undefined }
	| { readonly kind: "which"; readonly among: readonly Spot[] }
	| { readonly kind: "waits" }
	| Card
	| { readonly kind: "sent"; readonly to: WorkspaceId };

interface Card {
	readonly kind: "card";
	/** None until the person chose. */
	readonly to: Target | undefined;
	readonly among: readonly Target[];
	readonly message: string;
}

/** A session that gets the message, or the place where a new one starts. */
interface Target {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly session: Spot["row"];
}

/** The card for a message that the person asked for with `text`; `here` is the workspace on screen. */
export function cardFor(job: Job, text: string, spots: readonly Spot[], here: WorkspaceId | undefined): Card {
	const { do: what, where = "", message = "" } = job;
	const shown = spots.find(({ workspace }) => workspace === here);
	const parent = shown?.row?.parent ?? here;
	const sessions = spots.filter(({ row }) => row !== undefined);
	const places = spots.filter(({ row }) => row === undefined);
	const starts = [...places, PI];

	// A model may name another session than the person did.
	const heard = areAlike(where, text) ? spotsFor(where, spots) : spotsFor(text, spots, 0);
	const named = what === "send" ? heard : spotsFor(where, places);
	const beside = starts.find(({ workspace }) => workspace === parent);
	const first = [...named, ...(beside === undefined ? [] : [beside])];
	const [only, more] = named;

	const all = new Set([
		...(what === "send" ? [...named, ...sessions].slice(0, named.length + LISTED) : []),
		...first,
		...starts,
	]);

	const known = more === undefined ? only : undefined;
	const to = known ?? (what === "send" ? undefined : (beside ?? PI));

	return {
		kind: "card",
		to: to === undefined ? undefined : targetOf(to),
		among: [...all].map(targetOf),
		message,
	};
}

export function JobNote(props: {
	readonly shown: Shown;
	readonly spots: readonly Spot[];
	/** Everything that waits for the person's answer. */
	readonly asked: readonly RequestView[];
	readonly onShow: (shown: Shown | undefined) => void;
	readonly onGo: (to: Spot) => void;
	readonly onClose: () => void;
	/** Something is about to go to this session. */
	readonly onSend: (session: WorkspaceId) => void;
}): ReactNode {
	const { shown, spots, asked, onShow, onGo, onClose, onSend } = props;
	const t = useWords();
	const links = useLinks();

	const go = (workspace: WorkspaceId) => {
		onShow(undefined);
		onClose();
		links.open({ kind: "workspace", workspace });
	};

	switch (shown.kind) {
		case "there": {
			const { to, from, say } = shown;
			const isAsking = asked.some(({ workspace }) => workspace === to.workspace);

			return (
				<div className={styles["note"]} data-pet-note="">
					<p>{isAsking ? t("hereItAsks") : (say ?? t("hereItIs"))}</p>
					{from === undefined || from.workspace === to.workspace ? null : (
						<div className={styles["acts"]}>
							<span className={styles["grow"]} />
							<Button
								density="compact"
								hierarchy="tertiary"
								onClick={() => {
									go(from.workspace);
								}}
							>
								{t("backTo", from.name)}
							</Button>
						</div>
					)}
				</div>
			);
		}

		case "offer": {
			const { to } = shown;

			return to === undefined ? (
				<div className={styles["note"]} data-pet-note="">
					<p>{t("yoursToDo")}</p>
				</div>
			) : (
				<div className={styles["note"]} data-pet-note="">
					<p>{t("yoursToDoThere")}</p>
					<div className={styles["acts"]}>
						<Button
							density="compact"
							hierarchy="secondary"
							onClick={() => {
								onGo(to);
							}}
						>
							{t("takeMeThere")}
						</Button>
						<span className={styles["grow"]} />
						<NotNow onShow={onShow} />
					</div>
				</div>
			);
		}

		case "which":
			return (
				<div className={styles["note"]} data-pet-note="">
					<p>{t("whichOne")}</p>
					<ul className={styles["list"]}>
						{shown.among.slice(0, LISTED).map((spot) => (
							<li key={spot.workspace}>
								<button
									onClick={() => {
										onGo(spot);
									}}
									type="button"
								>
									<span>{spot.name}</span>
									<small>{spot.place}</small>
								</button>
							</li>
						))}
					</ul>
				</div>
			);

		case "waits":
			return <Waits asked={asked} onClose={onClose} onGo={go} onShow={onShow} spots={spots} />;
		case "card":
			return <SendCard card={shown} onSend={onSend} onShow={onShow} />;

		case "sent":
			return (
				<div className={styles["note"]} data-pet-note="">
					<p>{t("onItsWay")}</p>
					<div className={styles["acts"]}>
						<span className={styles["grow"]} />
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								go(shown.to);
							}}
						>
							{t("open")}
						</Button>
					</div>
				</div>
			);
	}
}

function NotNow({ onShow }: { readonly onShow: (shown: undefined) => void }): ReactNode {
	const t = useWords();

	return (
		<Button
			density="compact"
			hierarchy="tertiary"
			onClick={() => {
				onShow(undefined);
			}}
		>
			{t("notNow")}
		</Button>
	);
}

function Waits(props: {
	readonly asked: readonly RequestView[];
	readonly spots: readonly Spot[];
	readonly onShow: (shown: undefined) => void;
	readonly onClose: () => void;
	readonly onGo: (workspace: WorkspaceId) => void;
}): ReactNode {
	const { asked, spots, onShow, onClose, onGo } = props;
	const t = useWords();
	const links = useLinks();
	const unread = spots.filter(isUnread);
	const count = asked.length + unread.length;

	return (
		<div className={styles["note"]} data-pet-note="">
			<p>{t("waitsForYou", count)}</p>
			{count === 0 ? null : (
				<ul className={styles["list"]}>
					{asked.slice(0, LISTED).map(({ workspace, request, place, description }) => (
						<li key={request}>
							<button
								onClick={() => {
									onShow(undefined);
									onClose();

									links.open(
										{ kind: "workspace", workspace },
										{ kind: "app", app: CodingApp, piece: [INBOX_SEGMENT, request] },
									);
								}}
								type="button"
							>
								<span>{description}</span>
								<small>{place}</small>
							</button>
						</li>
					))}
					{unread.slice(0, Math.max(0, LISTED - asked.length)).map(({ workspace, name, row }) => (
						<li key={workspace}>
							<button
								onClick={() => {
									onGo(workspace);
								}}
								type="button"
							>
								<span>{name}</span>
								<small>
									{t("answered")} <TimeAgo at={summaryOf(row).answeredAt ?? NEVER} />
								</small>
							</button>
						</li>
					))}
				</ul>
			)}
			{count > LISTED ? <small>{t("andMore", count - LISTED)}</small> : null}
		</div>
	);
}

function SendCard(props: {
	readonly card: Card;
	readonly onShow: (shown: Shown | undefined) => void;
	readonly onSend: (session: WorkspaceId) => void;
}): ReactNode {
	const { card, onShow, onSend } = props;
	const { to, among, message } = card;
	const session = to?.session;
	const isNew = to !== undefined && session === undefined;
	const t = useWords();
	const host = useHost();
	const sending = useAction();
	const place = useWorkspace(isNew ? to.workspace : undefined, NOTHING);
	const make = place.kind === "ready" ? place.held.can.make : undefined;
	const isRefused = place.kind === "ready" && make === undefined;
	/** The session a first try made, so that a second one doesn't make another. */
	const made = useRef<{ readonly place: WorkspaceId; readonly session: WorkspaceId }>(undefined);
	const request = useRef(uuidv7());
	const id = useId();

	const send = async () => {
		if (to === undefined) {
			return;
		}

		const sent = await sending.run(async (context) => {
			let goal = to.workspace;

			if (session === undefined) {
				if (made.current?.place !== to.workspace) {
					if (make === undefined) {
						throw new Error(t("cantStart"));
					}

					const args = {
						kind: SessionWorkspace.name,
						name: t("newSession"),
						input: { nameFromFirstMessage: true },
					};

					const { workspace } = await make.makeWorkspace(args, context);
					made.current = { place: to.workspace, session: workspace };
				}

				goal = made.current.session;
			}

			await host.root(async (ctx) => {
				if (isNew) {
					// Its answer is unread until the person opens it.
					const mark = { mark: ReadAt.name, value: BEFORE_ALL };
					await (await ctx.get(MyMarks, {})).set({ workspace: goal, row: goal, ...mark }, ctx);
				}

				const conversation = session === undefined ? ROOT_MAIN : (summaryOf(session).main ?? ROOT_MAIN);

				const chat = withTicks(
					await ctx.get(AgentConversation, { session: sessionOf(goal), conversation }),
					"send",
				);

				if (chat === undefined) {
					throw new Error(t("cantWrite"));
				}

				onSend(goal);
				await chat.submit({ parts: [message.trim()], whenBusy: "steer", requestId: request.current }, ctx);
			}, context);

			return goal;
		});

		if (sent.kind === "done") {
			onShow({ kind: "sent", to: sent.value });
		}
	};

	return (
		<form
			className={styles["note"]}
			data-pet-card=""
			data-pet-note=""
			onSubmit={(event) => {
				event.preventDefault();
				void send();
			}}
		>
			<p>{t(isNew ? "wouldStart" : "wouldPassOn")}</p>
			<label className={styles["field"]}>
				<small>{t("where")}</small>
				<select
					disabled={sending.pending}
					onChange={(event) => {
						const next = among.find(({ workspace }) => workspace === event.target.value);

						if (next !== undefined) {
							onShow({ ...card, to: next });
						}
					}}
					value={to?.workspace ?? ""}
				>
					{to === undefined ? <option value="">{t("choose")}</option> : null}
					{among.map(({ workspace, name, session: old }) => (
						<option key={workspace} value={workspace}>
							{old === undefined ? t("newSessionIn", name) : name}
						</option>
					))}
				</select>
			</label>
			<div className={styles["field"]}>
				<label htmlFor={id}>
					<small>{t("message")}</small>
				</label>
				<TextArea
					disabled={sending.pending}
					id={id}
					maxLength={MESSAGE_MAX}
					onValueChange={(text) => {
						onShow({ ...card, message: text });
					}}
					rows={3}
					value={message}
				/>
			</div>
			<small>{hintOf()}</small>
			<div className={styles["acts"]}>
				<Button
					density="compact"
					disabled={message.trim() === "" || to === undefined || (isNew && make === undefined)}
					hierarchy="primary"
					pending={sending.pending}
					type="submit"
				>
					{t(isNew ? "start" : "send")}
				</Button>
				<span className={styles["grow"]} />
				<NotNow onShow={onShow} />
			</div>
			<ErrorLine text={sending.error} />
		</form>
	);

	function hintOf(): string {
		if (isNew) {
			return t(isRefused ? "cantStart" : "startsWith");
		}

		return session !== undefined && isWorking(session) ? t("readsItSoon") : "";
	}
}

function targetOf(spot: Spot): Target {
	const { workspace, name, row } = spot;

	return { workspace, name, session: row };
}

function isUnread({ row }: Spot): boolean {
	const seen = row?.marks[ReadAt.name];

	return (
		typeof seen === "number" && row !== undefined && !isWorking(row) && seen < (summaryOf(row).answeredAt ?? NEVER)
	);
}

function summaryOf(row: Spot["row"]): Partial<SessionSummary> {
	return row?.summary ?? {};
}
