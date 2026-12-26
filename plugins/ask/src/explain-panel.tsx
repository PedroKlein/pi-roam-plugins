import { Button, Input, Stack } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { Explain, type ExplainArgs } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";

type Turn = ExplainArgs["turns"][number];

const NOTHING = [] as const;

interface Props {
	readonly session: SessionId;
	readonly about: Pick<ExplainArgs, "conversation" | "question" | "option">;
	readonly onClose: () => void;
}

/** Explains `about` once it opens, then answers follow-ups. The turns live only here. */
export function ExplainPanel({ session, about, onClose }: Props): ReactNode {
	const { t } = useMessages(messages);
	const hold = useHeld(Explain, { session }, NOTHING);
	const send = hold.kind === "ready" ? hold.held.can.send : undefined;
	const action = useAction();
	const [turns, setTurns] = useState<readonly Turn[]>([]);
	const [refused, setRefused] = useState<string>();
	const [ask, setAsk] = useState("");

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

	const submit = async () => {
		const follow = ask.trim() === "" ? undefined : ask.trim();
		show(await request(follow), follow);
	};

	const open = useEffectEvent(async () => request().then(show));
	const ready = send !== undefined;

	useEffect(() => {
		if (ready) {
			void open();
		}
	}, [ready]);

	const problem = action.pending ? undefined : (action.error ?? refused);
	const waiting = action.pending || hold.kind === "loading";
	const barred = !waiting && !ready;

	return (
		<Stack align="stretch" aria-live="polite" className={styles["explain"]} data-ask-explained="" gap="small">
			<div className={styles["explainHead"]}>
				<span className={styles["quiet"]}>{t("explainPrivate")}</span>
				<Button density="compact" hierarchy="tertiary" onClick={onClose}>
					{t("explainClose")}
				</Button>
			</div>
			{turns.map((turn, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever added at the end
				<Stack align="stretch" gap="xSmall" key={index}>
					{turn.ask === "" ? null : <span className={styles["prompt"]}>{turn.ask}</span>}
					<span className={styles["words"]} data-ask-explanation="">
						{turn.answer}
					</span>
				</Stack>
			))}
			{waiting ? <span className={styles["quiet"]}>{t("explaining")}</span> : null}
			{barred ? <span className={styles["quiet"]}>{t("explainUnavailable")}</span> : null}
			{problem === undefined ? null : (
				<div className={styles["explainHead"]}>
					<span className={styles["words"]} role="alert">
						{problem}
					</span>
					<Button density="compact" hierarchy="secondary" onClick={() => void submit()}>
						{t("explainRetry")}
					</Button>
				</div>
			)}
			{turns.length === 0 ? null : (
				<form
					className={styles["follow"]}
					onSubmit={(event) => {
						event.preventDefault();

						if (ask.trim() !== "") {
							void submit();
						}
					}}
				>
					<Input
						aria-label={t("explainAsk")}
						data-ask-follow=""
						disabled={action.pending}
						maxLength={2000}
						onValueChange={setAsk}
						placeholder={t("explainAsk")}
						value={ask}
					/>
					<Button disabled={action.pending || ask.trim() === ""} hierarchy="secondary" type="submit">
						{t("explainSend")}
					</Button>
				</form>
			)}
		</Stack>
	);
}
