// The plugin's part of the main chat's message box: the button that lists the apps, lines that come from a terminal, and
// what Pi waits for.
import { Button, Composer, IconButton } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { Sentence, slot, TerminalIcon, useAction } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import type { Wait } from "../contract.ts";
import { chatShown } from "./beside.ts";
import { useNow } from "./clock.ts";
import { BellIcon } from "./icons.tsx";
import { OpenRoute } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { sinceWords, useWords } from "./words.ts";

/** The button beside the message box's others. */
export function OpenButton({ where: { session } }: ComposerButtonProps): ReactNode {
	const t = useWords();

	return session === undefined ? null : (
		<IconButton
			aria-label={t("openTerminal")}
			className={styles["open"]}
			data-terminal-open=""
			density="compact"
			hierarchy="tertiary"
			onClick={() => {
				openModalRoute(OpenRoute, [session]);
			}}
		>
			<TerminalIcon />
		</IconButton>
	);
}

export function InChat({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<InMain conversation={conversation} session={session} />
	);
}

interface InMainProps {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

function InMain({ session, conversation }: InMainProps): ReactNode {
	const main = useMainConversation(session);
	const here = useSessionHere(session);

	return main.kind === "ready" && main.main === conversation && here !== undefined ? <Here here={here} /> : null;
}

function Here({ here }: { readonly here: SessionHere }): ReactNode {
	const { session, waits } = here;
	const t = useWords();
	const actions = Composer.useActions();

	useEffect(
		() =>
			chatShown(session, {
				say: ({ from, text }) => {
					const label = t("linesFrom", text.split("\n").length, from);
					const chip = { kind: "paste", id: uuidv7(), label, text: `${t("fromTerminal", from)}\n\n${text}` };
					actions.insert([chip, "\n"], { at: "end" });
					actions.focus({ at: "end" });
				},
			}),
		[session, actions, t],
	);

	return waits.map((wait) => <WaitLine here={here} key={wait.id} wait={wait} />);
}

function WaitLine({ here, wait }: { readonly here: SessionHere; readonly wait: Wait }): ReactNode {
	const t = useWords();
	const stopping = useAction();
	const now = useNow(5000);
	const send = here.runner?.can.send;
	const { name, pattern, since } = wait;

	return (
		<div className={styles["waits"]} data-terminal-waits={name}>
			<BellIcon />
			<span className={styles["grow"]}>
				<Sentence
					slots={[<b key="name">{name}</b>, <code key="pattern">{pattern}</code>]}
					text={pattern === undefined ? t("goesOnWhen", slot(0)) : t("goesOnPrints", slot(0), slot(1))}
				/>
			</span>
			<span className={styles["quiet"]}>{sinceWords(now - since)}</span>
			{send === undefined ? null : (
				<Button
					density="compact"
					hierarchy="tertiary"
					onClick={() => void stopping.run(async (ctx) => send.stopWaiting({ id: wait.id }, ctx))}
					pending={stopping.pending}
				>
					{t("stopWaiting")}
				</Button>
			)}
		</div>
	);
}
