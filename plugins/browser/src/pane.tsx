// The Browser pane: the session's browser live (`LiveView` over the view socket) with its controls, who has control and
// the last steps. A person with Use on the machine takes control: then their input reaches the page (`screen.tsx`) and
// the browser's controls work, and the agents' calls wait until they hand it back (or close the pane).
import { Button, Input, Text } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, Request, type RequestId, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	type Action,
	type PlainAccess,
	useAction,
	useHeld,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { ConversationPicker } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type JSX, useEffect, useId, useRef, useState } from "react";
import {
	type Act,
	type Asker,
	BrowserView,
	type ClosedBrowser,
	type Driver,
	type PageDialog,
	type Step,
	type TabRow,
} from "../contract.ts";
import { messages } from "../messages.ts";
import type { BrowserOwner } from "./agent-browser.ts";
import { DialogSheet } from "./dialog-sheet.tsx";
import { Closed, Hidden, NoPage, NotInstalled } from "./empty.tsx";
import { type LiveState, LiveView } from "./live-view.ts";
import styles from "./pane.module.css";
import { useRecent } from "./recent.ts";
import { Screen } from "./screen.tsx";
import { SIZES, type SizeName } from "./sizes.ts";
import { Steps } from "./steps.tsx";
import { NavRow, SizeMenu, TabStrip } from "./toolbar.tsx";

type Plain = PlainAccess<typeof BrowserView>;

const FIELDS = ["driver", "askers", "tabs", "size", "steps", "dialog", "closed", "asked"] as const;
const AGENT_BUSY_MS = 60_000;

/** The Browser pane of `session`, at the browser of the conversation chosen, else of the one the area shows. */
export function BrowserPane({
	session,
	conversation: own,
	route,
}: SidePartProps<ConversationKey | undefined>): JSX.Element {
	const conversation = route.value ?? own;

	return (
		<div className={styles["whole"]}>
			<ConversationPicker onPick={route.go} session={session} value={conversation} />
			<BrowserOf conversation={conversation} key={`${session}/${conversation}`} session={session} />
		</div>
	);
}

function BrowserOf({ session, conversation }: BrowserOwner): JSX.Element {
	const { t } = useMessages(messages);
	const hold = useHeld(BrowserView, { session, conversation }, FIELDS);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);

	switch (hold.kind) {
		case "loading":
			return <Text className={styles["quiet"]}>{t("loading")}</Text>;
		case "unavailable":
			return <Text role="alert">{hold.why ?? ""}</Text>;
		case "failed":
			return <Text role="alert">{hold.error}</Text>;
		case "ready":
			return <Live action={action} browser={hold.held.data} plain={hold.held.plain} session={session} />;
	}
}

function Live({
	session,
	browser: { driver, askers, tabs, size, steps, dialog, closed, asked },
	plain,
	action,
}: {
	readonly session: SessionId;
	readonly browser: BrowserNow;
	readonly plain: Plain;
	readonly action: Action;
}): JSX.Element {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const driving = driver?.you === true;
	const lastStep = steps.at(-1);
	const agentBusy = useRecent(lastStep?.at, AGENT_BUSY_MS);
	const [frame, setFrame] = useState<string>();
	const [state, setState] = useState<LiveState>("connecting");

	const [live] = useState(
		() =>
			new LiveView(
				async () => {
					try {
						return (await plain.watch({}, BACKGROUND_CONTEXT)).url;
					} catch {
						return undefined;
					}
				},
				{
					onFrame: setFrame,
					onState: (now) => {
						setState(now);

						if (now !== "on") {
							setFrame(undefined);
						}
					},
				},
			),
	);

	useEffect(() => {
		live.start();

		return () => {
			live.stop();
		};
	}, [live]);

	const request = useHeld(Request, asked === null ? undefined : { request: asked as RequestId }, []);
	const respond = request.kind === "ready" ? request.held.can.respond : undefined;
	const [note, setNote] = useState("");
	const noteField = useId();

	const handOver = async () => {
		await action.run(async (ctx) => {
			await plain.handBack({}, ctx);
			await respond?.answer({ answer: { note: note.trim() } }, ctx);
		});

		setNote("");
	};

	// Closing the pane while driving hands the browser back: the agents' calls would wait for no one.
	const handBack = useRef<(() => void) | undefined>(undefined);

	useEffect(() => {
		handBack.current = driving
			? () => {
					void plain.handBack({}, BACKGROUND_CONTEXT);
				}
			: undefined;
	}, [driving, plain]);

	useEffect(
		() => () => {
			handBack.current?.();
		},
		[],
	);

	if (state === "missing") {
		return (
			<NotInstalled
				onCheck={() => {
					setState("connecting");
					live.start();
				}}
			/>
		);
	}

	if (state === "hidden") {
		return <Hidden steps={steps} />;
	}

	const act = (what: Static<typeof Act>) => {
		void action.run(async (ctx) => plain.act(what, ctx));
	};

	if (state === "off") {
		const opening = {
			pending: action.pending,
			error: action.error,
			onOpen: (url: string) => {
				act({ action: "open", url });
			},
		};

		return closed === null || closed.url === "" || closed.url === "about:blank" ? (
			<NoPage {...opening} />
		) : (
			<Closed {...opening} closed={closed} />
		);
	}

	const url = tabs.find(({ active }) => active)?.url;
	const elsewhere = driver !== null && !driving;
	const disabled = !driving || action.pending;
	const hasAsked = askers.some(({ you }) => you);
	const [asker] = driving ? askers : [];
	const mayAsk = elsewhere && !hasAsked;
	const takeLabel = elsewhere ? "takeOver" : "take";
	const askLabel = mayAsk ? "askControl" : takeLabel;
	let line = t(agentBusy ? "agentUses" : "agentIdle");
	let who = agentBusy ? "agent" : "none";

	if (driving) {
		line = t("youDrive");
		who = "person";
	} else if (driver !== null) {
		line = t(hasAsked ? "youAsked" : "otherDrives", driver.name);
		who = "person";
	} else if (dialog !== null) {
		line = t("pageWaits");
		who = "page";
	} else if (asked !== null) {
		line = t("needsYou");
		who = "page";
	}

	return (
		<section className={styles["pane"]} data-browser-pane={session} data-narrow={narrow ? "" : undefined}>
			{narrow && tabs.length < 2 ? null : <TabStrip disabled={disabled} onAct={act} tabs={tabs} />}
			<NavRow disabled={disabled} onAct={act} url={url ?? ""}>
				{narrow ? null : (
					<SizeMenu
						disabled={elsewhere || action.pending}
						onSize={(next) => {
							void action.run(async (ctx) => plain.resize({ size: next }, ctx));
						}}
						size={size}
					/>
				)}
			</NavRow>
			<Screen
				driving={driving}
				frame={frame}
				lastStep={driving || dialog !== null ? undefined : lastStep}
				live={live}
				narrow={narrow}
				size={SIZES[size]}
			>
				{dialog === null ? null : (
					<DialogSheet
						dialog={dialog}
						key={dialog.message}
						onAnswer={(answer) => {
							void action.run(async (ctx) => plain.answerDialog(answer, ctx));
						}}
						pending={action.pending || elsewhere}
						url={url}
					/>
				)}
			</Screen>
			<div className={styles["status"]} data-narrow={narrow ? "" : undefined}>
				<span aria-hidden="true" className={styles["dot"]} data-who={who} />
				<output className={styles["statusText"]}>{action.error ?? line}</output>
				<Button
					className={driving ? undefined : styles["plain"]}
					density={narrow ? "default" : "compact"}
					disabled={action.pending}
					hierarchy={driving ? "primary" : "secondary"}
					onClick={() => {
						void (driving
							? handOver()
							: action.run(async (ctx) => (mayAsk ? plain.askControl({}, ctx) : plain.take({}, ctx))));
					}}
				>
					{t(driving ? "handBack" : askLabel)}
				</Button>
			</div>
			{asker === undefined ? null : (
				<div className={styles["asker"]} data-browser-asker={asker.name}>
					<strong className={styles["statusText"]}>{t("wantsControl", asker.name)}</strong>
					<div className={styles["answers"]}>
						{([false, true] as const).map((give) => (
							<Button
								density={narrow ? "default" : "compact"}
								disabled={action.pending}
								hierarchy={give ? "primary" : "tertiary"}
								key={String(give)}
								onClick={() => {
									void action.run(async (ctx) => plain.answerAsker({ person: asker.person, give }, ctx));
								}}
							>
								{give ? t("giveControl", asker.name) : t("keepControl")}
							</Button>
						))}
					</div>
				</div>
			)}
			{driving && respond !== undefined ? (
				<div className={styles["note"]}>
					<label className={styles["noteLabel"]} htmlFor={noteField}>
						{t("noteForAgent")}
					</label>
					<Input
						id={noteField}
						maxLength={4000}
						onValueChange={setNote}
						placeholder={t("notePlaceholder")}
						value={note}
					/>
				</div>
			) : null}
			{driving ? null : <Steps steps={steps} />}
		</section>
	);
}

/** The state of a session's browser, as `BrowserView` tells it. */
interface BrowserNow {
	readonly driver: Static<typeof Driver> | null;
	readonly askers: Static<typeof Asker>[];
	readonly tabs: Static<typeof TabRow>[];
	readonly size: SizeName;
	readonly steps: Static<typeof Step>[];
	readonly dialog: Static<typeof PageDialog> | null;
	readonly closed: Static<typeof ClosedBrowser> | null;
	readonly asked: string | null;
}
