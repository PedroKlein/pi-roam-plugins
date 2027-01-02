import { Button, IconButton, Input, Stack } from "@earendil-works/elanor-react";
import type { RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import {
	ArrowUpwardIcon,
	LockIcon,
	plugin,
	useAction,
	useHeld,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { Explain, type ExplainArgs } from "../contract.ts";
import { messages } from "../messages.ts";
import { askPlugin } from "../plugin.ts";
import styles from "./ask.module.css";

type Turn = ExplainArgs["turns"][number];

const NOTHING = [] as const;

/** What was explained in the forms of this page, so opening it again asks nothing. Gone with a reload. */
const Explained = plugin(askPlugin.name).pageSlot<readonly Turn[]>("explained", { initial: [] });

interface Props {
	readonly request: RequestId;
	readonly session: SessionId;
	readonly about: Pick<ExplainArgs, "conversation" | "question" | "option">;
	/** Whether the person asked for it: else a button does, as it spends a model request. */
	readonly isAsked: boolean;
	readonly onAsk: () => void;
	/** What stands beside the follow-up. */
	readonly children: ReactNode;
}

/** Explains `about` in private, with follow-ups. */
export function Explanation({ request: form, session, about, isAsked, onAsk, children }: Props): ReactNode {
	const { t } = useMessages(messages);
	const hold = useHeld(Explain, { session }, NOTHING);
	const send = hold.kind === "ready" ? hold.held.can.send : undefined;
	const action = useAction();
	const key = JSON.stringify([form, about.question.label, about.option]);
	const [turns, setTurns] = usePageSlot(Explained, key);
	const [refused, setRefused] = useState<string>();
	const [ask, setAsk] = useState("");
	const last = useRef<HTMLDivElement>(null);

	const request = async (follow?: string) =>
		send === undefined
			? undefined
			: action.run(async (ctx) =>
					send.explain(
						{ ...about, turns: turns.slice(-20), ...(follow === undefined ? {} : { ask: follow }) },
						ctx,
					),
				);

	const show = (result: Awaited<ReturnType<typeof request>>, follow = "") => {
		if (result?.kind !== "done") {
			return;
		}

		const { value } = result;

		if ("error" in value) {
			setRefused(value.error);

			return;
		}

		setRefused(undefined);
		setTurns([...turns, { ask: follow, answer: value.text }]);
		setAsk("");
	};

	const submit = async (words = ask) => {
		const follow = words.trim() === "" ? undefined : words.trim();
		show(await request(follow), follow);
	};

	const open = useEffectEvent(async () => request().then(show));
	const ready = send !== undefined;

	useEffect(() => {
		if (ready && isAsked && turns.length === 0) {
			void open();
		}
	}, [ready, isAsked, turns.length]);

	useEffect(() => {
		if (turns.length > 1) {
			last.current?.scrollIntoView({ block: "start", behavior: "smooth" });
		}
	}, [turns.length]);

	const problem = action.pending ? undefined : (action.error ?? refused);
	const waiting = action.pending || hold.kind === "loading";
	const barred = !waiting && !ready;

	const { options = [] } = about.question;

	const suggestions = [
		...(about.option === undefined ? [] : [t("askRegret")]),
		...(about.option === undefined && options.length > 1 ? [t("askCompare")] : []),
		t("askSimpler"),
	].filter((words) => turns.every((turn) => turn.ask !== words));

	return (
		<>
			<Stack align="stretch" aria-live="polite" className={styles["turns"]} gap="large">
				{turns.map((turn, index) => (
					<Stack
						align="stretch"
						className={styles["turn"]}
						gap="medium"
						// biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever added at the end
						key={index}
						ref={index === turns.length - 1 ? last : undefined}
					>
						{turn.ask === "" ? null : <span className={styles["asked"]}>{turn.ask}</span>}
						<span className={styles["words"]} data-ask-explanation="">
							{turn.answer}
						</span>
					</Stack>
				))}
				{waiting ? <span className={styles["quiet"]}>{t("explaining")}</span> : null}
				{barred ? <span className={styles["quiet"]}>{t("cannotSend")}</span> : null}
				{problem === undefined ? null : (
					<div className={styles["problem"]}>
						<span className={styles["words"]} role="alert">
							{problem}
						</span>
						<Button density="compact" hierarchy="secondary" onClick={() => void submit()}>
							{t("explainRetry")}
						</Button>
					</div>
				)}
				{isAsked || turns.length > 0 || waiting || barred ? null : (
					<Button className={styles["explainNow"]} data-ask-explain-now="" hierarchy="secondary" onClick={onAsk}>
						{about.option === undefined ? t("explainQuestion") : t("explainOption", about.option)}
					</Button>
				)}
				{turns.length === 0 || waiting || suggestions.length === 0 ? null : (
					<div className={styles["suggestions"]}>
						{suggestions.map((words) => (
							<Button
								data-ask-suggestion={words}
								density="compact"
								hierarchy="secondary"
								key={words}
								onClick={() => {
									// Try again asks the same.
									setAsk(words);
									void submit(words);
								}}
							>
								{words}
							</Button>
						))}
					</div>
				)}
			</Stack>
			<div className={styles["detailsFoot"]}>
				<form
					className={styles["askLine"]}
					onSubmit={(event) => {
						event.preventDefault();

						if (ask.trim() !== "") {
							void submit();
						}
					}}
				>
					{turns.length === 0 ? null : (
						<div className={styles["follow"]}>
							<Input
								aria-label={t("explainAsk")}
								data-ask-follow=""
								disabled={action.pending}
								maxLength={2000}
								onValueChange={setAsk}
								placeholder={t("explainAsk")}
								value={ask}
							/>
							<IconButton
								aria-label={t("explainSend")}
								disabled={action.pending || ask.trim() === ""}
								hierarchy="secondary"
								type="submit"
							>
								<ArrowUpwardIcon />
							</IconButton>
						</div>
					)}
					<div className={styles["private"]}>
						<LockIcon />
						<span className={styles["quiet"]}>{t("explainPrivate")}</span>
					</div>
				</form>
				{children}
			</div>
		</>
	);
}
