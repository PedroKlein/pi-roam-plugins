// The line under a terminal: the repo and branch it is in, and how it stands.
import { Button } from "@earendil-works/elanor-react";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import type { Checkout } from "../contract.ts";
import { useNow } from "./clock.ts";
import type { TerminalRow } from "./roam-terminals.ts";
import type { SessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { sinceWords, useWords, type Words } from "./words.ts";

/** Someone may switch the branch in the terminal. */
const LOOK_MS = 10_000;

interface FooterProps {
	readonly here: SessionHere;
	readonly row: TerminalRow;
	/** What shows while it runs. */
	readonly children: ReactNode;
	/** Opens what ran there again; nothing for a shell. */
	readonly onAgain: (() => void) | undefined;
}

export function TerminalFooter({ here, row, children, onAgain }: FooterProps): ReactNode {
	const t = useWords();
	const checkout = useCheckout(here, row.terminal);
	const machine = here.machineOf(row.location);
	const { run } = row;

	return (
		<footer className={styles["foot"]} data-terminal-foot="">
			<span className={styles["grow"]}>{checkout === undefined ? null : placeWords(checkout, machine, t)}</span>
			{run.kind === "running" ? (
				children
			) : (
				<>
					<span data-terminal-ended="">{run.exitCode === null ? t("ended") : t("endedCode", run.exitCode)}</span>
					{onAgain === undefined ? null : (
						<Button density="compact" hierarchy="tertiary" onClick={onAgain}>
							{t("startAgain")}
						</Button>
					)}
				</>
			)}
		</footer>
	);
}

const placeWords = ({ name, branch }: Checkout, machine: string, t: Words): string =>
	branch === undefined ? t("inFolder", name, machine) : t("inRepo", name, branch, machine);

export function RunningFor({ row }: { readonly row: TerminalRow }): ReactNode {
	const t = useWords();

	return <span>{t("runningFor", sinceWords(useNow(LOOK_MS) - row.openedAt))}</span>;
}

function useCheckout(here: SessionHere, terminal: TerminalId): Checkout | undefined {
	const looking = useAction();
	const [found, setFound] = useState<{ readonly terminal: TerminalId; readonly checkout: Checkout }>();
	const read = here.runner?.can.read;
	const canRead = read !== undefined;

	const look = useEffectEvent((at: TerminalId): void => {
		void looking
			.overlap(async (ctx) => read?.checkout({ terminal: at }, ctx))
			.then((looked) => {
				if (looked.kind === "done" && looked.value !== undefined) {
					setFound({ terminal: at, checkout: looked.value });
				}
			});
	});

	useEffect(() => {
		if (!canRead) {
			return undefined;
		}

		look(terminal);

		const timer = setInterval(() => {
			look(terminal);
		}, LOOK_MS);

		return () => {
			clearInterval(timer);
		};
	}, [canRead, terminal]);

	return found?.terminal === terminal ? found.checkout : undefined;
}
