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
import { doneByPerson, type HeldPlan, replied, skipped } from "./acts.ts";
import { type Me, useMeHere } from "./me.ts";
import { useOwnPlan } from "./own-plan.ts";
import { StepParts } from "./parts.tsx";
import styles from "./plan.module.css";
import { ReviewFields } from "./review-form.tsx";
import { StepIcon } from "./step-icon.tsx";
import { freeSteps, heldBy, isClosed, isSplit, partsOf, waitsFor } from "./steps.ts";
import { partsText, resultOf, took, useWords, type Words } from "./words.ts";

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
	const waits = asked && step.review === true ? step.request : undefined;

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
					{open && step.status !== "doing" && !isSplit(step) ? null : <StepNote step={step} steps={steps} />}
				</button>
				{step.by === undefined || isClosed(step) || isSplit(step) ? null : <Worker session={session} step={step} />}
				{offer}
				{open && step.startedAt !== undefined && step.endedAt !== undefined ? (
					<span className={styles["quiet"]}>{took(step.endedAt - step.startedAt, t)}</span>
				) : null}
				{waits !== undefined && !open ? (
					<Button
						className={styles["small"]}
						data-plan-answer=""
						density="compact"
						hierarchy="secondary"
						onClick={() => {
							setOpen(true);
						}}
					>
						{t("answer")}
					</Button>
				) : null}
				{asked && waits === undefined && edit !== undefined ? (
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
			{isSplit(step) && live ? <StepParts session={session} step={step} steps={steps} /> : null}
			<div hidden={!open} id={details}>
				{open && waits !== undefined && edit !== undefined ? (
					<div className={styles["details"]}>
						<ReviewFields
							onAnswer={(answer) => void action.run(async (context) => replied(waits, answer, host, context))}
							pending={action.pending}
							request={waits}
						/>
					</div>
				) : null}
				{open && isSplit(step) && !live ? <StepParts session={session} step={step} steps={steps} /> : null}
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

	if (isSplit(step) && partsOf(step).length > 0) {
		return <span className={styles["quiet"]}>{partsText(step, t)}</span>;
	}

	if (step.status === "doing") {
		const note = partsOf(step)[0]?.note ?? step.note;

		return (
			<span className={styles["quiet"]}>
				{note === undefined ? null : `${note}, `}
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

	if (step.review === true && step.request !== undefined) {
		return step.who !== undefined && me.leaves(step) ? t("scriptWaitsFor", step.who.name) : t("scriptWaits");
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
	readonly step: Step;
	readonly session: SessionId | undefined;
}

/** Who has the step: a subagent of this session, or the session that took it from a shared plan. */
function Worker({ step: { by, parts }, session }: WorkerProps): ReactNode {
	if (by === undefined) {
		return null;
	}

	return by.session === session ? (
		<SubagentChip agent={parts?.at(-1)?.agent} by={by} />
	) : (
		<SessionChip session={by.session} />
	);
}

interface SubagentChipProps {
	readonly by: NonNullable<Step["by"]>;
	/** The subagent a script gave the step to; without, the one that took it. */
	readonly agent: string | undefined;
}

function SubagentChip({ by: { session, conversation }, agent: name }: SubagentChipProps): ReactNode {
	const agent = useSessionAgent(session, ["subagents"]);
	const open = useOpenConversation();

	const row =
		agent.kind === "ready"
			? agent.held.data.subagents.rows.find((subagent) =>
					name === undefined ? subagent.conversation === conversation : subagent.name === name,
				)
			: undefined;

	if (row === undefined) {
		return null;
	}

	return (
		<button
			className={styles["chip"]}
			disabled={open === undefined}
			onClick={() => open?.(row.conversation)}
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
