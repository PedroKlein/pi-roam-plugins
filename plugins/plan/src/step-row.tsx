// One step in the pane: its line, and opened what counts as done, what came out, and a note to the agent.
import { Button, IconButton, TextArea } from "@earendil-works/elanor-react";
import type { EpochMs, SessionId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	Menu,
	MoreHorizIcon,
	useAction,
	useHost,
	useLinks,
	usePopup,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useId, useState } from "react";
import type { Step } from "../contract.ts";
import { doneByPerson, type HeldPlan, skipped } from "./acts.ts";
import { type Me, useMeHere } from "./me.ts";
import { useOwnPlan } from "./own-plan.ts";
import styles from "./plan.module.css";
import { StepIcon } from "./step-icon.tsx";
import { freeSteps, heldBy, isClosed, waitsFor } from "./steps.ts";
import { resultOf, took, useWords, type Words } from "./words.ts";

interface StepRowProps {
	readonly step: Step;
	readonly held: HeldPlan;
	/** The session the plan lives in; none for a plan shared by several. */
	readonly session: SessionId | undefined;
	/** What a free step of a shared plan offers. */
	readonly offer?: ReactNode;
}

export function StepRow({ step, held, session, offer }: StepRowProps): ReactNode {
	const t = useWords();
	const [open, setOpen] = useState(false);
	const details = useId();
	const action = useAction(held);
	const host = useHost();
	const { steps } = held.data;
	const edit = held.can.edit;
	const me = useMeHere();
	const asked = step.yours && !me.leaves(step) && freeSteps(steps).includes(step);
	const live = step.status === "doing" || step.status === "stuck";

	return (
		<li className={styles["step"]} data-open={open} data-plan-step={step.id} data-tone={toneOf(step, asked)}>
			<div className={styles["stepLine"]}>
				<StepIcon status={step.status} yours={step.yours} />
				<button
					aria-controls={details}
					aria-expanded={open}
					className={styles["stepButton"]}
					onClick={() => {
						setOpen(!open);
					}}
					type="button"
				>
					<span className={live || asked ? styles["strong"] : undefined}>{step.title}</span>
					{open && step.status !== "doing" ? null : <StepNote step={step} steps={steps} />}
				</button>
				{step.by === undefined || isClosed(step) ? null : <Worker by={step.by} session={session} />}
				{offer}
				{open && step.startedAt !== undefined && step.endedAt !== undefined ? (
					<span className={styles["quiet"]}>{took(step.endedAt - step.startedAt, t)}</span>
				) : null}
				{asked && edit !== undefined ? (
					<Button
						aria-label={t("doneYours", step.title)}
						className={styles["small"]}
						data-plan-done=""
						density="compact"
						hierarchy="secondary"
						onClick={() => void action.run(async (context) => doneByPerson(edit, step, host, context))}
						pending={action.pending}
					>
						{t("done")}
					</Button>
				) : null}
				{open && edit !== undefined ? <StepMenu edit={edit} step={step} /> : null}
			</div>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
			<div hidden={!open} id={details}>
				{open ? <Details held={held} step={step} /> : null}
			</div>
		</li>
	);
}

function toneOf(step: Step, asked: boolean): "now" | "you" | undefined {
	if (step.status === "doing") {
		return "now";
	}

	return asked || step.status === "stuck" ? "you" : undefined;
}

function StepNote({ step, steps }: { readonly step: Step; readonly steps: readonly Step[] }): ReactNode {
	const t = useWords();
	const me = useMeHere();
	const waits = waitsFor(step, steps);

	if (step.status === "doing") {
		return (
			<span className={styles["quiet"]}>
				{step.note === undefined ? null : `${step.note}, `}
				<TimeAgo at={(step.startedAt ?? 0) as EpochMs} />
			</span>
		);
	}

	const words = step.status === "todo" ? pendingOf(step, waits, me, t) : resultOf(step, me, t);

	return words === undefined ? null : <span className={styles["quiet"]}>{words}</span>;
}

function pendingOf(step: Step, waits: readonly Step[], me: Me, t: Words): string | undefined {
	if (waits.length > 0) {
		return t("after", waits.map(({ title }) => title).join(", "));
	}

	if (step.who !== undefined && me.leaves(step)) {
		return t("waitingFor", step.who.name);
	}

	return step.detail ?? (step.yours && step.who === undefined ? t("anyone") : undefined);
}

function Details({ step, held }: { readonly step: Step; readonly held: HeldPlan }): ReactNode {
	const t = useWords();
	const me = useMeHere();
	const { steps } = held.data;

	const titles = (some: readonly Step[]) =>
		some.length === 0 ? undefined : some.map(({ title }) => title).join(", ");

	const noted = { todo: undefined, doing: undefined, stuck: "inTheWay", done: "result", skipped: "why" } as const;
	const note = noted[step.status];

	const rows = [
		["details", step.detail],
		["doneWhen", step.doneWhen],
		["waitsFor", titles(waitsFor(step, steps))],
		["leadsTo", isClosed(step) ? undefined : titles(heldBy(step, steps))],
		["changed", step.changed],
		...(note === undefined ? [] : [[note, step.note] as const]),
	] as const;

	return (
		<div className={styles["details"]}>
			<dl className={styles["facts"]}>
				{rows.map(([name, value]) =>
					value === undefined ? null : (
						<div className={styles["fact"]} key={name}>
							<dt>{t(name)}</dt>
							<dd>{value}</dd>
						</div>
					),
				)}
				{step.comments.map(({ text, at, by }) => (
					<div className={styles["fact"]} key={at}>
						<dt>{by === undefined ? t("note") : me.name(by)}</dt>
						<dd>{text}</dd>
					</div>
				))}
			</dl>
			{isClosed(step) || held.can.edit === undefined ? null : <NoteField held={held} step={step} />}
		</div>
	);
}

function NoteField({ step, held }: { readonly step: Step; readonly held: HeldPlan }): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");
	const field = useId();
	const action = useAction(held);

	const add = async () => {
		const { done } = await action
			.run(async (context) => held.can.edit?.comment({ step: step.id, text: text.trim() }, context))
			.then(({ kind }) => ({ done: kind === "done" }));

		if (done) {
			setText("");
		}
	};

	return (
		<div className={styles["noteField"]}>
			<label className={styles["quiet"]} htmlFor={field}>
				{t("noteLabel")}
			</label>
			<TextArea data-plan-note="" id={field} maxLength={2000} onValueChange={setText} rows={2} value={text} />
			<div className={styles["noteFoot"]}>
				<span className={styles["quiet"]}>{t("noteHint")}</span>
				<Button
					data-plan-note-add=""
					disabled={text.trim() === ""}
					onClick={() => void add()}
					pending={action.pending}
				>
					{t("addNote")}
				</Button>
			</div>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</div>
	);
}

function StepMenu({
	step,
	edit,
}: {
	readonly step: Step;
	readonly edit: NonNullable<HeldPlan["can"]["edit"]>;
}): ReactNode {
	const t = useWords();
	const popup = usePopup();
	const host = useHost();
	const action = useAction();

	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<IconButton aria-label={t("stepMenu", step.title)} density="compact" hierarchy="tertiary">
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							{isClosed(step) ? null : (
								<>
									<Menu.Item
										onClick={() =>
											void action.run(async (context) => doneByPerson(edit, step, host, context))
										}
									>
										{t("markDone")}
									</Menu.Item>
									<Menu.Item
										onClick={() => void action.run(async (context) => skipped(edit, [step], host, context))}
									>
										{t("skip")}
									</Menu.Item>
								</>
							)}
							{step.status === "todo" ? null : (
								<Menu.Item
									onClick={() =>
										void action.run(async (context) => edit.mark({ step: step.id, status: "todo" }, context))
									}
								>
									{t("putBack")}
								</Menu.Item>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</>
	);
}

interface WorkerProps {
	readonly by: NonNullable<Step["by"]>;
	readonly session: SessionId | undefined;
}

/** Who has the step: a subagent of this session, or the session that took it from a shared plan. */
function Worker({ by, session }: WorkerProps): ReactNode {
	return by.session === session ? <SubagentChip by={by} /> : <SessionChip session={by.session} />;
}

function SubagentChip({ by: { session, conversation } }: Pick<WorkerProps, "by">): ReactNode {
	const agent = useSessionAgent(session, ["subagents"]);
	const open = useOpenConversation();

	const row =
		agent.kind === "ready"
			? agent.held.data.subagents.rows.find((subagent) => subagent.conversation === conversation)
			: undefined;

	if (row === undefined) {
		return null;
	}

	return (
		<button
			className={styles["chip"]}
			disabled={open === undefined}
			onClick={() => open?.(conversation)}
			type="button"
		>
			{row.name}
		</button>
	);
}

function SessionChip({ session }: { readonly session: SessionId }): ReactNode {
	const t = useWords();
	const place = useWorkspace(session, ["info"]);
	const own = useOwnPlan(session, ["steps"]);
	const links = useLinks();

	if (place.kind !== "ready") {
		return null;
	}

	const steps = own?.held.data.steps;

	return (
		<span className={styles["taken"]}>
			{steps === undefined ? null : (
				<span className={styles["quiet"]}>{t("count", steps.filter(isClosed).length, steps.length)}</span>
			)}
			<a className={styles["chip"]} href={links.href({ kind: "workspace", workspace: session })}>
				{place.held.data.info.name}
			</a>
		</span>
	);
}
