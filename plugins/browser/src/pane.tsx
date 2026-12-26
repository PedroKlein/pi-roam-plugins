// The Browser pane: the session's browser live (`LiveView` over the view socket), with who has control. A person with
// Use on the machine takes control: then their input reaches the page (`screen.tsx`), and the agents' calls wait until
// they hand it back (or close the pane).
import { Button, Text } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import { type Action, type PlainAccess, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type JSX, useEffect, useRef, useState } from "react";
import { BrowserView, type Driver, type PageDialog } from "../contract.ts";
import { messages } from "../messages.ts";
import { DialogSheet } from "./dialog-sheet.tsx";
import { Closed, NoPage, NotInstalled } from "./empty.tsx";
import { type LivePage, type LiveState, LiveView } from "./live-view.ts";
import styles from "./pane.module.css";
import { Screen } from "./screen.tsx";

type Plain = PlainAccess<typeof BrowserView>;

/** The Browser pane of `session`. */
export function BrowserPane({ session }: SidePartProps<undefined>): JSX.Element {
	const { t } = useMessages(messages);
	const hold = useHeld(BrowserView, { session }, ["driver", "dialog"]);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);

	switch (hold.kind) {
		case "loading":
			return <Text className={styles["faded"]}>{t("loading")}</Text>;
		case "unavailable":
			return <Text role="alert">{hold.why ?? ""}</Text>;
		case "failed":
			return <Text role="alert">{hold.error}</Text>;
		case "ready":
			return (
				<Live
					action={action}
					dialog={hold.held.data.dialog}
					driver={hold.held.data.driver}
					key={session}
					plain={hold.held.plain}
					session={session}
				/>
			);
	}
}

function Live({
	session,
	driver,
	dialog,
	plain,
	action,
}: {
	readonly session: SessionId;
	readonly driver: Static<typeof Driver> | null;
	readonly dialog: Static<typeof PageDialog> | null;
	readonly plain: Plain;
	readonly action: Action;
}): JSX.Element {
	const { t } = useMessages(messages);
	const driving = driver?.you === true;
	const [frame, setFrame] = useState<string>();
	const [page, setPage] = useState<LivePage>();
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
					onPage: setPage,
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

	if (state === "off" && !driving) {
		return page === undefined || page.url === "about:blank" ? <NoPage /> : <Closed page={page} />;
	}

	let line = t("agentDrives");

	if (driver !== null) {
		line = driver.you ? t("youDrive") : t("otherDrives", driver.name);
	} else if (dialog !== null) {
		line = t("pageWaits");
	}

	return (
		<section className={styles["pane"]} data-browser-pane={session}>
			<div className={styles["bar"]}>
				<Text className={styles["address"]} title={page?.url}>
					{page?.url ?? ""}
				</Text>
				<Button
					density="compact"
					disabled={action.pending || (driver !== null && !driving)}
					hierarchy={driving ? "primary" : "tertiary"}
					onClick={() => {
						void action.run(async (ctx) => (driving ? plain.handBack({}, ctx) : plain.take({}, ctx)));
					}}
				>
					{driving ? t("handBack") : t("take")}
				</Button>
			</div>
			<Text className={styles["faded"]}>{action.error ?? line}</Text>
			<Screen
				driving={driving}
				frame={frame}
				live={live}
				onShape={(size) => {
					void plain.fit(size, BACKGROUND_CONTEXT).catch(() => undefined);
				}}
			>
				{dialog === null ? null : (
					<DialogSheet
						dialog={dialog}
						key={dialog.message}
						onAnswer={(answer) => {
							void action.run(async (ctx) => plain.answerDialog(answer, ctx));
						}}
						pending={action.pending || (driver !== null && !driving)}
						url={page?.url}
					/>
				)}
			</Screen>
		</section>
	);
}
