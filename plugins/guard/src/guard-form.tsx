// The question about a paused command, the same in the conversation, the Inbox and the full sheet.
import { Button, Notice, TextArea } from "@earendil-works/elanor-react";
import { PersonIcon, PickRow, type RequestFormProps, RowList, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { type GuardAnswer, type GuardInput, listed } from "../contract.ts";
import { messages } from "../messages.ts";
import { Command } from "./command.tsx";
import { ENDS, type End, untilOf } from "./ends.ts";
import styles from "./guard.module.css";
import { useMyId } from "./me.ts";

type Props = RequestFormProps<GuardInput, GuardAnswer>;

export function GuardForm(props: Props): ReactNode {
	const { input, status, canAnswer, refreshing } = props;
	const open = status === "open" && (canAnswer || refreshing);

	return (
		<div className={styles["form"]} data-guard-form="">
			{open || !props.compact ? (
				<>
					<Command ranges={input.rules.flatMap(({ ranges }) => ranges)} text={input.command} />
					<Place input={input} />
					<Prompted input={input} />
				</>
			) : (
				<p className={styles["ran"]}>{input.command}</p>
			)}
			{open ? <Choices {...props} /> : <Outcome {...props} />}
		</div>
	);
}

/** A folder under the person's home as `~/…`. */
const short = (folder: string): string => folder.replace(/^\/(?:Users|home)\/[^/]+/, "~");

function Place({ input: { kind, folder, terminal, subagent } }: Pick<Props, "input">): ReactNode {
	const { t } = useMessages(messages);
	const place = folder === undefined ? t("sessionFolder") : short(folder);

	const line = (): string => {
		if (kind === "read" || kind === "change") {
			return t(kind === "read" ? "reads" : "changes");
		}

		if (terminal !== undefined) {
			return subagent === undefined ? t("typedInto", terminal, place) : t("typedBy", subagent, terminal, place);
		}

		return subagent === undefined ? t("runsIn", place) : t("runsAs", subagent, place);
	};

	return <p className={styles["place"]}>{line()}</p>;
}

/** Whose message led here, when it is someone else's. */
function Prompted({ input: { prompted } }: Pick<Props, "input">): ReactNode {
	const { t } = useMessages(messages);
	const me = useMyId();

	if (prompted === undefined || prompted.person === me) {
		return null;
	}

	return (
		<p className={styles["prompted"]} data-guard-prompted="">
			<PersonIcon />
			{t("workingOn", prompted.name, prompted.text)}
		</p>
	);
}

function Outcome({ mine }: Props): ReactNode {
	const { t } = useMessages(messages);

	if (mine === undefined || mine === null) {
		return null;
	}

	const { decision, note } = mine;
	const words = { once: t("allowedOnce"), session: t("allowedSession"), deny: t("denied") }[decision];

	return (
		<p className={styles["place"]} data-guard-outcome={decision}>
			{decision === "deny" && note !== undefined ? t("deniedNote", note) : words}
		</p>
	);
}

function Choices(props: Props): ReactNode {
	const { input, pending, canAnswer, failed } = props;
	const { t } = useMessages(messages);
	const [step, setStep] = useState<"choose" | "session" | "deny">("choose");
	const [end, setEnd] = useState<End>("endHour");
	const [note, setNote] = useState("");
	const noteId = useId();
	const disabled = pending || !canAnswer;

	const send = (answer: GuardAnswer): void => {
		void props.answer(answer);
	};

	const deny = (): void => {
		const instead = note.trim();

		if (instead === "") {
			void props.decline();
		} else {
			send({ decision: "deny", note: instead });
		}
	};

	const back = (
		<Button
			data-guard-back=""
			hierarchy="tertiary"
			onClick={() => {
				setStep("choose");
			}}
		>
			{t("back")}
		</Button>
	);

	return (
		<>
			{step === "deny" ? (
				<div className={styles["note"]}>
					<label htmlFor={noteId}>{t("instead")}</label>
					<TextArea
						autoFocus
						data-guard-note=""
						id={noteId}
						maxLength={4000}
						onValueChange={setNote}
						placeholder={t("insteadEmpty")}
						rows={2}
						value={note}
					/>
				</div>
			) : null}
			{step === "session" ? (
				<div className={styles["note"]}>
					<p className={styles["place"]}>{t("sessionNote", listed(input.rules.map(({ name }) => name)))}</p>
					<RowList>
						<PickRow
							data={{ "data-guard-ends": "" }}
							label={t("ends")}
							onPick={disabled ? undefined : setEnd}
							options={ENDS.map((value) => ({ value, label: t(value) }))}
							value={end}
						/>
					</RowList>
				</div>
			) : null}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("failed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["actions"]}>
				{step === "choose" ? (
					<>
						<Button
							data-guard-deny=""
							disabled={disabled}
							hierarchy="tertiary"
							onClick={() => {
								setStep("deny");
							}}
						>
							{t("deny")}
						</Button>
						<Button
							data-guard-session=""
							disabled={disabled}
							hierarchy="secondary"
							onClick={() => {
								setStep("session");
							}}
						>
							{t("allowSession")}
						</Button>
						<Button
							data-guard-once=""
							disabled={disabled}
							onClick={() => {
								send({ decision: "once" });
							}}
							pending={pending}
						>
							{t("allowOnce")}
						</Button>
					</>
				) : (
					<>
						{back}
						<Button
							data-guard-confirm={step}
							disabled={disabled}
							onClick={
								step === "deny"
									? deny
									: () => {
											send({ decision: "session", until: untilOf(end) });
										}
							}
							pending={pending}
						>
							{t(step === "deny" ? "deny" : "allow")}
						</Button>
					</>
				)}
			</div>
		</>
	);
}
