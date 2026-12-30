// What the conversation keeps: a card while Pi waits for a terminal, and one for how it went.
import { Button } from "@earendil-works/elanor-react";
import { agentTool, type Context, checkValue, type FacetSelf, type SessionId } from "@earendil-works/pi-roam/v1";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import {
	type EntryRendererProps,
	entryRenderer,
	type ItemCall,
	toolCard,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { AppsKind, type Wait, type Went, WentEntry } from "../contract.ts";
import { messages } from "../messages.ts";
import { useNow } from "./clock.ts";
import { BellIcon } from "./icons.tsx";
import { showTerminal } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import { Started } from "./started.ts";
import styles from "./terminal.module.css";
import { sinceWords, useWords } from "./words.ts";
import { tookWords } from "./words-for-pi.ts";

const LOOK_MS = 3000;
const LINES_LIVE = 2;
const LINES_AFTER = 3;

export function terminalCards(self: FacetSelf): void {
	const words = (
		done: "callList" | "callStart" | "callWait",
		running: "callingList" | "callingStart" | "callingWait",
	) => ({
		describe: () => ({ kind: "tool", verb: messages.message(done) }) as const,
		running: () => ({ kind: "tool", verb: messages.message(running) }) as const,
	});

	const moment = { standalone: true, item: StartedCard } as const;
	toolCard(self, agentTool(AppsKind.name, "list"), words("callList", "callingList"));
	toolCard(self, agentTool(AppsKind.name, "start"), { ...words("callStart", "callingStart"), ...moment });
	toolCard(self, agentTool(AppsKind.name, "wait"), { ...words("callWait", "callingWait"), ...moment });
	entryRenderer(self, WentEntry, WentCard);
}

function StartedCard({ call }: { readonly call: ItemCall }): ReactNode {
	const started = startedBy(call);

	return started === undefined ? null : <Live session={call.session} started={started} />;
}

/** What the call kept, else its answer while its script still runs. */
function startedBy({ subject, output }: ItemCall): Started | undefined {
	let kept: unknown = subject;

	if (kept === undefined && output !== undefined) {
		try {
			kept = JSON.parse(output);
		} catch {
			return undefined;
		}
	}

	return checkValue(Started, kept) === undefined ? (kept as Started) : undefined;
}

function Live({ session, started }: { readonly session: SessionId; readonly started: Started }): ReactNode {
	const t = useWords();
	const here = useSessionHere(session);
	const { terminal, name, wakes } = started;
	const wait = here?.waits.find((each) => each.terminal === terminal);
	const row = here?.rows.find((each) => each.terminal === terminal);

	if (here !== undefined && wait !== undefined) {
		return <WaitCard here={here} wait={wait} />;
	}

	return (
		<div className={styles["quietLine"]}>
			<span className={styles["grow"]}>{t(wakes ? "didWait" : "didStart", name)}</span>
			{row === undefined ? null : <OpenIt session={session} terminal={terminal} word="open" />}
		</div>
	);
}

function WaitCard({ here, wait }: { readonly here: SessionHere; readonly wait: Wait }): ReactNode {
	const t = useWords();
	const now = useNow(5000);
	const lines = useTail(here, wait.terminal);

	return (
		<section className={styles["card"]} data-terminal-card="waits">
			<header>
				<BellIcon />
				<span className={styles["grow"]}>
					<b>{t("isRunning", wait.name)}</b>
					<span className={styles["quiet"]}>{t("startedAgo", sinceWords(now - wait.since))}</span>
				</span>
				<OpenIt session={here.session} terminal={wait.terminal} word="watch" />
			</header>
			{lines === "" ? null : <pre>{lines}</pre>}
		</section>
	);
}

function titleOf(how: Went["how"]): "wentClosed" | "wentPrinted" | "wentError" | "wentEnd" {
	if ("closed" in how) {
		return "wentClosed";
	}

	if ("printed" in how) {
		return "wentPrinted";
	}

	return (how.exitCode ?? 0) === 0 ? "wentEnd" : "wentError";
}

function WentCard({ entry, session }: EntryRendererProps<Went>): ReactNode {
	const t = useWords();
	const here = useSessionHere(session);
	const { name, how, tookMs, lines, terminal } = entry.data;
	const took = tookWords(tookMs);
	const code = "exitCode" in how ? how.exitCode : null;
	const isError = code !== null && code !== 0;
	const isThere = here?.rows.some((row) => row.terminal === terminal) === true;

	return (
		<section className={styles["card"]} data-terminal-card="went">
			<header>
				<span aria-hidden="true" className={styles["dot"]} data-state={isError ? "failed" : "running"} />
				<span className={styles["grow"]}>
					<b>{t(titleOf(how), name)}</b>
					<span className={styles["quiet"]}>{code === null ? t("after", took) : t("afterCode", took, code)}</span>
				</span>
				{isThere ? <OpenIt session={session} terminal={terminal} word="open" /> : null}
			</header>
			{lines === "" ? null : <pre>{lines.split("\n").slice(-LINES_AFTER).join("\n")}</pre>}
		</section>
	);
}

interface OpenItProps {
	readonly session: SessionId;
	readonly terminal: TerminalId;
	readonly word: "open" | "watch";
}

function OpenIt({ session, terminal, word }: OpenItProps): ReactNode {
	const t = useWords();

	return (
		<Button
			density="compact"
			hierarchy="tertiary"
			onClick={() => {
				showTerminal(session, terminal, "beside");
			}}
		>
			{t(word)}
		</Button>
	);
}

/** The terminal's last lines, looked at while it is shown. */
function useTail(here: SessionHere, terminal: TerminalId): string {
	const looking = useAction();
	const [tail, setTail] = useState("");
	const canRead = here.runner?.can.read !== undefined;

	const look = useEffectEvent((at: TerminalId): void => {
		const read = async (ctx: Context) => here.runner?.can.read?.tail({ terminal: at, lines: LINES_LIVE }, ctx);

		void looking.overlap(read).then((found) => {
			if (found.kind === "done" && found.value !== undefined) {
				setTail(found.value);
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

	return tail;
}
