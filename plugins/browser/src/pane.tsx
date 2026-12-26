// The Browser pane: the session's browser live (`LiveView` over the view socket), with who has control. A person with
// Use on the machine takes control: then their mouse, wheel and keys reach the page, and the agents' calls wait until
// they hand it back (or close the pane).
import { Button, Text } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import { type Action, type PlainAccess, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type JSX, type KeyboardEvent, type MouseEvent, useEffect, useRef, useState, type WheelEvent } from "react";
import { BrowserView, type Driver as DriverSchema } from "../contract.ts";
import { messages } from "../messages.ts";
import { LiveView } from "./live-view.ts";
import styles from "./pane.module.css";

type Plain = PlainAccess<typeof BrowserView>;

const MIN_WIDTH = 640;
const FIT_AFTER_MS = 400;
type Driver = Static<typeof DriverSchema> | null;

/** The Browser pane of `session`. */
export function BrowserPane({ session }: SidePartProps<undefined>): JSX.Element {
	const { t } = useMessages(messages);
	const hold = useHeld(BrowserView, { session }, ["driver"]);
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
	plain,
	action,
}: {
	readonly session: SessionId;
	readonly driver: Driver;
	readonly plain: Plain;
	readonly action: Action;
}): JSX.Element {
	const { t } = useMessages(messages);
	const driving = driver?.you === true;
	const [frame, setFrame] = useState<string>();
	const [address, setAddress] = useState("");
	const [connected, setConnected] = useState(false);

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
				{ onFrame: setFrame, onAddress: setAddress, onConnected: setConnected },
			),
	);

	// The browser's window takes the view's shape, at least `MIN_WIDTH` wide so sites keep their desktop layout; asked
	// again once the view stops changing size.
	const view = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const box = view.current;

		if (box === null) {
			return undefined;
		}

		let timer: ReturnType<typeof setTimeout> | undefined;
		let asked = "";

		const observer = new ResizeObserver(([entry]) => {
			clearTimeout(timer);

			timer = setTimeout(() => {
				const size = fitOf(entry?.contentRect);

				if (size !== undefined && `${String(size.width)}x${String(size.height)}` !== asked) {
					asked = `${String(size.width)}x${String(size.height)}`;
					void plain.fit(size, BACKGROUND_CONTEXT).catch(() => undefined);
				}
			}, FIT_AFTER_MS);
		});

		observer.observe(box);

		return () => {
			clearTimeout(timer);
			observer.disconnect();
		};
	}, [plain]);

	useEffect(() => {
		live.start();

		return () => {
			live.stop();
		};
	}, [live]);

	// Closing the pane while driving hands the browser back: the agents' calls would wait for no one.
	const handBack = useRef<(() => void) | undefined>(undefined);
	const keys = useRef<HTMLTextAreaElement>(null);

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

	const mouse = (eventType: string) => (event: MouseEvent<HTMLDivElement>) => {
		const box = frameOf(event.currentTarget);

		if (driving && eventType === "mousePressed") {
			event.preventDefault();
			keys.current?.focus();
		}

		if (driving && box !== undefined) {
			live.mouse(eventType, event, box, { button: buttonOf(event.button), clickCount: Math.max(1, event.detail) });
		}
	};

	const wheel = (event: WheelEvent<HTMLDivElement>) => {
		const box = frameOf(event.currentTarget);

		if (driving && box !== undefined) {
			live.mouse("mouseWheel", event, box, { deltaX: event.deltaX, deltaY: event.deltaY });
		}
	};

	const key = (eventType: "keyDown" | "keyUp") => (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (driving) {
			event.preventDefault();
			live.key(eventType, event);
		}
	};

	let line = t("agentDrives");

	if (driver !== null) {
		line = driver.you ? t("youDrive") : t("otherDrives", driver.name);
	}

	return (
		<section className={styles["pane"]} data-browser-pane={session}>
			<div className={styles["bar"]}>
				<Text className={styles["address"]} title={address}>
					{address}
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
			<div
				aria-label={t("pane")}
				className={styles["view"]}
				data-driving={driving ? "" : undefined}
				onMouseDown={mouse("mousePressed")}
				onMouseMove={(event) => {
					if (event.buttons !== 0) {
						mouse("mouseMoved")(event);
					}
				}}
				onMouseUp={mouse("mouseReleased")}
				onWheel={wheel}
				ref={view}
				role="application"
			>
				{/* The keys go to a field, as the page sends keys outside one to the composer. */}
				<textarea
					aria-label={t("keys")}
					className={styles["keys"]}
					disabled={!driving}
					onInput={(event) => {
						if (driving) {
							live.text(event.currentTarget.value);
						}

						event.currentTarget.value = "";
					}}
					onKeyDown={key("keyDown")}
					onKeyUp={key("keyUp")}
					ref={keys}
				/>
				{frame === undefined ? (
					<Text className={styles["faded"]}>{connected ? t("noPage") : t("connecting")}</Text>
				) : (
					<img alt="" className={styles["frame"]} draggable={false} src={frame} />
				)}
			</div>
		</section>
	);
}

/** The browser window's size for a view of `box`'s shape: at least `MIN_WIDTH` wide; none for a box with no size. */
function fitOf(box: DOMRectReadOnly | undefined): { width: number; height: number } | undefined {
	if (box === undefined || box.width < 50 || box.height < 50) {
		return undefined;
	}

	const width = Math.min(2560, Math.max(MIN_WIDTH, Math.round(box.width)));

	return { width, height: Math.min(2560, Math.max(240, Math.round((width * box.height) / box.width))) };
}

function frameOf(view: HTMLElement): HTMLImageElement | undefined {
	return view.querySelector("img") ?? undefined;
}

function buttonOf(button: number): string {
	switch (button) {
		case 1:
			return "middle";
		case 2:
			return "right";
		default:
			return "left";
	}
}
