// The session's terminals as tabs, with what closes one and what opens another.
import { IconButton } from "@earendil-works/elanor-react";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { AddIcon, CloseSmallIcon, ConfirmSheet, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import type { TerminalRow } from "./roam-terminals.ts";
import { OpenRoute } from "./routes.ts";
import type { SessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { nameOf, useWords } from "./words.ts";

interface TabsProps {
	readonly here: SessionHere;
	readonly shown: TerminalId | undefined;
	readonly onShow: (terminal: TerminalId) => void;
	/** After the shown one was closed. */
	readonly onClosed: () => void;
}

export function TerminalTabs({ here, shown, onShow, onClosed }: TabsProps): ReactNode {
	const t = useWords();
	const closing = useAction();
	const [busy, setBusy] = useState<TerminalRow>();
	const { rows, terminals, session, mayOpen } = here;

	const close = async (row: TerminalRow): Promise<void> => {
		const closed = await closing.run(async (ctx) => terminals.close({ terminal: row.terminal }, ctx));

		if (closed.kind !== "done") {
			return;
		}

		if (closed.value.kind === "busy") {
			setBusy(row);
		} else if (row.terminal === shown) {
			onClosed();
		}
	};

	return (
		<>
			<div className={styles["tabs"]} role="tablist">
				{rows.map((row) => {
					const name = nameOf(row, t);
					const isShown = row.terminal === shown;

					const isTwice = rows.some(
						(each) => each.name === row.name && each.location.folder !== row.location.folder,
					);

					return (
						<div
							className={styles["tab"]}
							data-shown={isShown}
							key={row.terminal}
							ref={isShown ? inSight : undefined}
						>
							<button
								aria-selected={isShown}
								data-terminal-tab={name}
								onClick={() => {
									onShow(row.terminal);
								}}
								role="tab"
								type="button"
							>
								<Dot run={row.run} />
								<span>{name}</span>
								{isTwice ? <span className={styles["quiet"]}>{lastPart(row.location.folder)}</span> : null}
							</button>
							{mayOpen ? (
								<button
									aria-label={t("closeOne", name)}
									className={styles["tabClose"]}
									onClick={() => void close(row)}
									type="button"
								>
									<CloseSmallIcon />
								</button>
							) : null}
						</div>
					);
				})}
			</div>
			{mayOpen ? (
				<IconButton
					aria-label={t("openTerminal")}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						openModalRoute(OpenRoute, [session]);
					}}
				>
					<AddIcon />
				</IconButton>
			) : null}
			<ErrorLine text={closing.error} />
			{busy === undefined ? null : (
				<ConfirmSheet
					act={t("stopAndClose")}
					onClose={() => {
						setBusy(undefined);
					}}
					onConfirm={async (ctx) => {
						await terminals.close({ terminal: busy.terminal, force: true }, ctx);

						if (busy.terminal === shown) {
							onClosed();
						}
					}}
					text={t("stopsIt")}
					title={t("stillRuns", nameOf(busy, t))}
				/>
			)}
		</>
	);
}

const inSight = (tab: HTMLElement | null): void => {
	tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
};

const lastPart = (folder: string): string => folder.split("/").findLast((part) => part !== "") ?? folder;

export function Dot({ run }: Pick<TerminalRow, "run">): ReactNode {
	const ended = run.kind === "ended" && (run.exitCode ?? 0) !== 0 ? "failed" : "ended";
	const state = run.kind === "running" ? "running" : ended;

	return <span aria-hidden="true" className={styles["dot"]} data-state={state} />;
}
