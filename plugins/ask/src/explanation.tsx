import { Button, Drawer, IconButton, Input, Stack } from "@earendil-works/elanor-react";
import type { RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import { CloseIcon, LockIcon, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { Explain, type ExplainArgs } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";

type Turn = ExplainArgs["turns"][number];

const NOTHING = [] as const;

/** Pi Roam's own width below which its sheets become drawers. */
const PHONE = "(max-width: 47.99rem)";

/** What was explained in the forms of this page, so opening it again asks nothing. Gone with a reload. */
const explanations = new Map<string, readonly Turn[]>();

interface Props {
	readonly request: RequestId;
	readonly session: SessionId;
	readonly about: Pick<ExplainArgs, "conversation" | "question" | "option">;
	readonly onClose: () => void;
}

/** Explains `about` beside the options, or on a phone in a drawer over them. */
export function Explanation(props: Props): ReactNode {
	const phone = useSyncExternalStore(watchPhone, isPhone);
	const { t } = useMessages(messages);
	const title = props.about.option ?? t("explainTitle");

	if (!phone) {
		return (
			<section aria-label={t("explainOption", title)} className={styles["explain"]}>
				<Turns {...props} title={title} />
			</section>
		);
	}

	return (
		<Drawer.Root
			onOpenChange={(open) => {
				if (!open) {
					props.onClose();
				}
			}}
			open
			swipeDirection="down"
		>
			<Drawer.Portal>
				<Drawer.Backdrop />
				<Drawer.Viewport>
					<Drawer.Popup aria-label={t("explainOption", title)}>
						<Drawer.Content>
							<Turns {...props} title={title} />
						</Drawer.Content>
					</Drawer.Popup>
				</Drawer.Viewport>
			</Drawer.Portal>
		</Drawer.Root>
	);
}

function Turns({ request: form, session, about, onClose, title }: Props & { readonly title: string }): ReactNode {
	const { t } = useMessages(messages);
	const hold = useHeld(Explain, { session }, NOTHING);
	const send = hold.kind === "ready" ? hold.held.can.send : undefined;
	const action = useAction();
	const key = JSON.stringify([form, about.question.label, about.option]);
	const [turns, setTurns] = useState(explanations.get(key) ?? []);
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
		const next = [...turns, { ask: follow, answer: value.text }];
		explanations.set(key, next);
		setTurns(next);
		setAsk("");
	};

	const submit = async (words = ask) => {
		const follow = words.trim() === "" ? undefined : words.trim();
		show(await request(follow), follow);
	};

	const open = useEffectEvent(async () => request().then(show));
	const ready = send !== undefined;

	useEffect(() => {
		if (ready && turns.length === 0) {
			void open();
		}
	}, [ready, turns.length]);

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
		<Stack align="stretch" aria-live="polite" data-ask-explained="" gap="medium">
			<div className={styles["explainHead"]}>
				<strong className={styles["explainTitle"]}>{title}</strong>
				<IconButton aria-label={t("explainClose")} data-ask-explain-close="" onClick={onClose}>
					<CloseIcon />
				</IconButton>
			</div>
			{turns.map((turn, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: turns are only ever added at the end
				<Stack align="stretch" gap="small" key={index}>
					{turn.ask === "" ? null : <span className={styles["asked"]}>{turn.ask}</span>}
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
			{turns.length === 0 || waiting || suggestions.length === 0 ? null : (
				<div className={styles["suggestions"]}>
					{suggestions.map((words) => (
						<Button
							data-ask-suggestion={words}
							density="compact"
							hierarchy="secondary"
							key={words}
							onClick={() => void submit(words)}
						>
							{words}
						</Button>
					))}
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
			<div className={styles["private"]}>
				<LockIcon />
				<span className={styles["quiet"]}>{t("explainPrivate")}</span>
			</div>
		</Stack>
	);
}

function isPhone(): boolean {
	return matchMedia(PHONE).matches;
}

function watchPhone(onChange: () => void): () => void {
	const query = matchMedia(PHONE);
	query.addEventListener("change", onChange);

	return () => {
		query.removeEventListener("change", onChange);
	};
}
