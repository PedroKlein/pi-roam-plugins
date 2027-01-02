// The line under a terminal: the repo and branch it is in, and how it stands.
import { Button } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import type { Place } from "../contract.ts";
import { useNow } from "./clock.ts";
import type { TerminalRow } from "./roam-terminals.ts";
import type { SessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { useAnswer } from "./use-answer.ts";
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
	const machine = here.machineOf(row.location);
	const { run, terminal } = row;
	const read = here.runner?.can.read;
	const place = useAnswer(read && (async (ctx) => read.place({ terminal }, ctx)), terminal, LOOK_MS);

	return (
		<footer className={styles["foot"]} data-terminal-foot="">
			<span className={styles["grow"]}>{place === undefined ? null : placeWords(place, machine, t)}</span>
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

const placeWords = ({ name, branch }: Place, machine: string, t: Words): string =>
	branch === undefined ? t("inFolder", name, machine) : t("inRepo", name, branch, machine);

export function RunningFor({ row }: { readonly row: TerminalRow }): ReactNode {
	const t = useWords();

	return <span>{t("runningFor", sinceWords(useNow(LOOK_MS) - row.openedAt))}</span>;
}
