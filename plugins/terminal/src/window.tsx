// The window over the session: a terminal in its full size, with the session's other terminals as tabs.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import {
	CloseIcon,
	DockToRightIcon,
	ErrorLine,
	useAction,
	useCommand,
	useCommandKeys,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, openModalRoute, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useEffect, useEffectEvent, useRef } from "react";
import type { App } from "../contract.ts";
import { AppKeys, commandOf, OpenAnApp } from "./app-commands.tsx";
import { type PlaceApps, useAppsHere } from "./apps-here.ts";
import { chatOf, useWindowOpen } from "./beside.ts";
import { TerminalFooter } from "./footer.tsx";
import { RoamPane } from "./roam-pane.tsx";
import type { TerminalRow } from "./roam-terminals.ts";
import { OpenRoute, WindowRoute, type windowRoute } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import { TerminalTabs } from "./tabs.tsx";
import styles from "./terminal.module.css";
import { useOpen } from "./use-open.ts";
import { useWords } from "./words.ts";

const INPUT = "[data-terminal-input]";

type Shown = ReturnType<typeof windowRoute.parse> & object;

export function TerminalWindow({ route, close }: ModalRouteProps<Shown["value"]>): ReactNode {
	const { session, terminal } = route.value;
	const t = useWords();
	const { ref } = useOverlayCommandScope();
	const popup = useRef<HTMLDivElement>(null);
	const isNarrow = useNarrowViewport();
	const here = useSessionHere(session);
	const places = useAppsHere(session);
	useWindowOpen();

	/** Escape belongs to what runs in the terminal, as long as the keys go there. */
	const isTheApps = (): boolean => popup.current?.querySelector(INPUT)?.contains(document.activeElement) === true;

	return (
		<Modal.Root
			onOpenChange={(isOpen, { reason }) => {
				if (!isOpen && !(reason === "escape-key" && isTheApps())) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport className={styles["viewport"]} data-narrow={isNarrow}>
					<Modal.Popup
						aria-label={t("terminals")}
						className={styles["window"]}
						data-terminal-window=""
						initialFocus={popup}
						onFocus={({ target, currentTarget }) => {
							// The dialog takes the focus itself when what had it goes, as another tab's terminal does.
							if (target === currentTarget || target === popup.current) {
								currentTarget.querySelector<HTMLElement>(INPUT)?.focus();
							}
						}}
						ref={ref}
					>
						<div className={styles["whole"]} ref={popup} tabIndex={-1}>
							{here === undefined || places === undefined ? null : (
								<Shows close={close} here={here} places={places} shown={terminal} />
							)}
						</div>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

interface ShowsProps {
	readonly here: SessionHere;
	readonly places: readonly PlaceApps[];
	readonly shown: TerminalId;
	readonly close: () => void;
}

function Shows({ here, places, shown, close }: ShowsProps): ReactNode {
	const t = useWords();
	const isNarrow = useNarrowViewport();
	const { open, action } = useOpen(here);
	const { session, rows } = here;
	const row = rows.find((each) => each.terminal === shown);
	const apps = places.flatMap((place) => place.apps);
	const app = row && apps.find(({ name }) => name === row.name);
	const beside = chatOf(session).showBeside;

	const show = (terminal: TerminalId): void => {
		openModalRoute(WindowRoute, [session, terminal]);
	};

	useCommand(OpenAnApp, () => {
		openModalRoute(OpenRoute, [session]);
	});

	useQuit(here, row, app, close);
	useKeysInside(shown);

	return (
		<>
			<AppKeys
				apps={apps}
				onOpen={async (each) => {
					if (each.id === app?.id) {
						close();
					} else {
						await open(each, "window");
					}
				}}
			/>
			<header className={styles["head"]}>
				<TerminalTabs here={here} onClosed={close} onShow={show} shown={shown} />
				<span className={styles["space"]} />
				{beside === undefined || isNarrow ? null : (
					<Button
						data-terminal-beside=""
						density="compact"
						hierarchy="tertiary"
						iconStart={<DockToRightIcon />}
						onClick={() => {
							close();
							beside(shown);
						}}
					>
						{t("moveBeside")}
					</Button>
				)}
				<IconButton aria-label={t("close")} density="compact" hierarchy="tertiary" onClick={close}>
					<CloseIcon />
				</IconButton>
			</header>
			<ErrorLine text={action.error} />
			{row === undefined ? (
				<p className={styles["none"]}>{t("gone")}</p>
			) : (
				<>
					<RoamPane here={here} onSaid={close} terminal={shown} />
					{isNarrow && row.run.kind === "running" ? null : (
						<TerminalFooter
							here={here}
							onAgain={app === undefined ? undefined : () => void open(app, "window", row.location)}
							row={row}
						>
							{app === undefined ? <span>{t("escApp")}</span> : <HideKey app={app} />}
						</TerminalFooter>
					)}
				</>
			)}
		</>
	);
}

function HideKey({ app }: { readonly app: App }): ReactNode {
	const t = useWords();
	const keys = useCommandKeys(commandOf(app));

	return keys === null ? (
		<span>{t("escApp")}</span>
	) : (
		<span>
			{t("escHide")} <kbd className={styles["key"]}>{keys}</kbd>
		</span>
	);
}

/** Someone who quits an app is done with it: the window closes and the terminal goes. An error stays to be read. */
function useQuit(here: SessionHere, row: TerminalRow | undefined, app: App | undefined, close: () => void): void {
	const removing = useAction();
	const ran = useRef<TerminalId>(undefined);

	const quit = useEffectEvent((terminal: TerminalId) => {
		if (app?.shows === "window" && !app.tells) {
			close();
			void removing.run(async (ctx) => here.terminals.close({ terminal }, ctx));
		}
	});

	const terminal = row?.terminal;
	const run = row?.run;
	const isRunning = run?.kind === "running";
	const isDone = run?.kind === "ended" && run.exitCode === 0;

	useEffect(() => {
		if (isRunning) {
			ran.current = terminal;
		} else if (isDone && terminal !== undefined && ran.current === terminal) {
			quit(terminal);
		}
	}, [terminal, isRunning, isDone]);
}

/** Puts the keys into the shown terminal once it is drawn, after a dialog that closed gave the focus back. */
function useKeysInside(shown: TerminalId): void {
	useEffect(() => {
		let frame = 0;

		const enter = (): void => {
			const input = document.querySelector<HTMLElement>(
				`[data-terminal-window] [data-terminal="${shown}"] ${INPUT}`,
			);

			if (input === null) {
				frame = requestAnimationFrame(enter);
			} else {
				input.focus();
			}
		};

		frame = requestAnimationFrame(enter);

		return () => {
			cancelAnimationFrame(frame);
		};
	}, [shown]);
}
