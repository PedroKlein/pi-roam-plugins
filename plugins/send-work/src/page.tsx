// The page of the person's own place: the box for work, and what they sent with where it went and how it stands.
import { Button, Heading } from "@earendil-works/elanor-react";
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	useAction,
	useLinks,
	useMessages,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { markOf, reasonOf, SessionMark } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { KeptFor, type Sent } from "../contract.ts";
import { messages } from "../messages.ts";
import { Box, Which } from "./box.tsx";
import { type DeskHere, useAsking, useDesk, useSessions } from "./desk-here.ts";
import styles from "./page.module.css";
import { Picker } from "./picker.tsx";
import { leftOf, nameOf } from "./words.ts";

const INFO = ["info"] as const;
const MINUTE_MS = 60_000;
/** How long after sending it is offered to take it back. */
const UNDO_MS = 2 * MINUTE_MS;

const NOTHING: readonly Sent[] = [];
const PLACES = ["place"] as const;
const ANY = ["place", "session", "temporary"] as const;

export function SendPage({ workspace }: WorkspaceViewProps): ReactNode {
	const { t } = useMessages(messages);
	const desk = useDesk();
	const [text, setText] = useState("");
	const sessions = useSessions(desk?.sent ?? NOTHING);
	const asking = useAsking();
	const now = useSyncExternalStore(everyMinute, thisMinute, thisMinute);

	if (desk === undefined) {
		return null;
	}

	const midnight = new Date(now).setHours(0, 0, 0, 0);
	const today = desk.sent.filter(({ at }) => at >= midnight);
	const earlier = desk.sent.filter(({ at }) => at < midnight);

	const list = (title: string, sent: readonly Sent[]) =>
		sent.length === 0 ? null : (
			<section>
				<h2>{title}</h2>
				<ul>
					{sent.map((each) => (
						<Row
							desk={desk}
							home={workspace}
							key={each.id}
							now={now}
							onBack={setText}
							sent={each}
							asks={asking.has(each.session ?? undefined)}
							session={sessions.find(({ row }) => row === (each.session as string | null))}
						/>
					))}
				</ul>
			</section>
		);

	return (
		<div className={styles["page"]} data-send-work="">
			<Heading level={1} size={2}>
				{t("sendWork")}
			</Heading>
			<Box desk={desk} onText={setText} text={text} />
			<div className={styles["lists"]}>
				{desk.sent.length === 0 ? <p>{t("empty")}</p> : null}
				{list(t("sentToday"), today)}
				{list(t("earlier"), earlier)}
			</div>
		</div>
	);
}

interface RowProps {
	readonly desk: DeskHere;
	readonly sent: Sent;
	/** Its session, once it has one. */
	readonly session: SelectionRow | undefined;
	/** Whether that waits for the person's answer. */
	readonly asks: boolean;
	readonly home: WorkspaceId;
	readonly now: number;
	/** Takes the words of what was taken back. */
	readonly onBack: (text: string) => void;
}

function Row({ desk, sent, session, asks, home, now, onBack }: RowProps): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const acting = useAction();
	const [isChoosing, setChoosing] = useState(false);
	const { id, text, state, at, fresh } = sent;
	const isTemporary = session?.parent === home;
	const isWaiting = state === "asks" || state === "failed";
	const moving = isTemporary ? "keepWhere" : "moveWhere";
	const asking = isWaiting ? "where" : moving;
	const [title = ""] = text.split("\n", 1);

	const move = async (to: Parameters<typeof desk.act.move>[0]["to"]) => {
		setChoosing(false);
		await acting.run(async (context) => desk.act.move({ id, to }, context));
	};

	const undo = async () => {
		const undone = await acting.run(async (context) => desk.act.undo({ id }, context));

		if (undone.kind === "done") {
			onBack(undone.value);
		}
	};

	const choose = () => {
		setChoosing(true);
	};

	return (
		<li data-sent={state}>
			<div className={styles["row"]}>
				<span className={styles["what"]}>
					{session === undefined ? (
						<b>{title}</b>
					) : (
						<a href={links.href({ kind: "workspace", workspace: session.row as WorkspaceId })}>{title}</a>
					)}
					<small>
						<Place home={home} now={now} sent={sent} session={session} />
					</small>
				</span>
				<Standing asks={asks} isTemporary={isTemporary} sent={sent} session={session} />
				{!isWaiting && (!fresh || now - at > UNDO_MS) ? null : (
					<Button density="compact" hierarchy="tertiary" onClick={() => void undo()}>
						{t(isWaiting ? "takeBack" : "undo")}
					</Button>
				)}
				{state === "sent" && fresh ? (
					<Button density="compact" hierarchy="tertiary" onClick={choose} pending={acting.pending}>
						{t(isTemporary ? "keep" : "move")}
					</Button>
				) : null}
			</div>
			{state === "asks" ? <Which found={sent} onPick={(option) => void move(option.to)} /> : null}
			<ErrorLine text={acting.error ?? (state === "failed" ? sent.problem : undefined)} />
			{isWaiting ? (
				<Button density="compact" hierarchy="tertiary" onClick={choose}>
					{t("another")}
				</Button>
			) : null}
			{isChoosing ? (
				<Picker
					desk={desk}
					offers={isWaiting ? ANY : PLACES}
					onClose={() => {
						setChoosing(false);
					}}
					onPick={(option) => void move(option.to)}
					title={t(asking)}
				/>
			) : null}
		</li>
	);
}

function Place({ sent: { to, state }, session, home, now }: Omit<RowProps, "desk" | "asks" | "onBack">): ReactNode {
	const { t } = useMessages(messages);
	const [kept] = usePreference(KeptFor);
	const place = useWorkspace(session?.parent, INFO);

	if (state === "finding") {
		return t("finding");
	}

	if (session === undefined || to === null) {
		return state === "sent" && to !== null ? nameOf(to, t) : t("nothingSent");
	}

	if (session.parent === home) {
		return `${t("temporary")}, ${leftOf(session.touchedAt + kept - now, t)}`;
	}

	const name = place.kind === "ready" ? place.held.data.info.name : "";

	if (to.to.kind === "session") {
		return `${t("goesOnIn", to.name)}, ${name}`;
	}

	return nameOf({ ...to, name }, t);
}

function Standing({
	sent,
	session,
	asks,
	isTemporary,
}: Pick<RowProps, "sent" | "session" | "asks"> & { readonly isTemporary: boolean }) {
	const { t } = useMessages(messages);

	if (session === undefined) {
		return sent.state === "failed" ? <span className={styles["standing"]}>{t("notSent")}</span> : null;
	}

	const words = {
		working: t("working"),
		"needs-you": t("asks"),
		failed: t("stopped"),
		none: t(isTemporary ? "answered" : "done"),
	} as const;

	// An agent that waits for an answer may count as working.
	const standing = asks ? "needs-you" : session.attention;
	const mark = asks ? "idle" : markOf(session);

	return (
		<span className={styles["standing"]} data-standing={standing}>
			{mark === "idle" ? null : <SessionMark reason={reasonOf(session)} status={mark} />}
			{words[standing]}
		</span>
	);
}

function everyMinute(changed: () => void): () => void {
	const timer = setInterval(changed, MINUTE_MS);

	return () => {
		clearInterval(timer);
	};
}

const thisMinute = (): number => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
