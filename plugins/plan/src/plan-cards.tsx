// What the conversation keeps of a plan: a card when it is made, changed and finished, and a quiet line for each step
// that started or ended. The pane beside the chat has the plan as it is now.
import { Button } from "@earendil-works/elanor-react";
import { agentTool, checkValue, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { useLinks, useThing } from "@earendil-works/pi-roam/v1/web";
import {
	type CardCall,
	type EntryRendererProps,
	type ItemCall,
	toolCard,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { Answered, type PlanId, PlanKind, type Step, type Who } from "../contract.ts";
import { messages } from "../messages.ts";
import { PlanIcon } from "./icons.tsx";
import { useMeHere } from "./me.ts";
import styles from "./plan.module.css";
import { StepIcon } from "./step-icon.tsx";
import { finishedAt, isFinished } from "./steps.ts";
import { Told } from "./told.ts";
import { ended, resultOf, took, useWords } from "./words.ts";

export function planToolCards(self: FacetSelf): void {
	const words = (
		done: "callFollowed" | "callTemplates" | "callMade" | "callStep" | "callRead" | "callRun" | "callWaited",
		running:
			| "callFollowing"
			| "callTemplating"
			| "callMaking"
			| "callStepping"
			| "callReading"
			| "callRunning"
			| "callWaiting",
	) => ({
		// A call that waits for a person is parked, which Roam words as done.
		describe: ({ status }: CardCall) =>
			({ kind: "tool", verb: messages.message(status === "parked" ? running : done) }) as const,
		running: () => ({ kind: "tool", verb: messages.message(running) }) as const,
	});

	const moment = { standalone: true, item: Moment } as const;
	toolCard(self, agentTool(PlanKind.name, "make"), { ...words("callMade", "callMaking"), ...moment });
	toolCard(self, agentTool(PlanKind.name, "follow"), { ...words("callFollowed", "callFollowing"), ...moment });
	toolCard(self, agentTool(PlanKind.name, "templates"), words("callTemplates", "callTemplating"));
	toolCard(self, agentTool(PlanKind.name, "step"), { ...words("callStep", "callStepping"), ...moment });
	toolCard(self, agentTool(PlanKind.name, "change"), { ...words("callStep", "callStepping"), ...moment });

	toolCard(self, agentTool(PlanKind.name, "run"), {
		...words("callRun", "callRunning"),
		...moment,
		// A row takes room even when it is empty: a split step's subagents stand in the pane alone.
		standalone: (args) => (args.kind === "cut" ? !args.text.includes('"part":') : args.value["part"] === undefined),
	});

	toolCard(self, agentTool(PlanKind.name, "wait"), { ...words("callWaited", "callWaiting"), ...moment });
	toolCard(self, agentTool(PlanKind.name, "read"), words("callRead", "callReading"));
}

function Moment({ call }: { readonly call: ItemCall }): ReactNode {
	const t = useWords();
	const told = toldBy(call);

	if (told === undefined) {
		return null;
	}

	if (told.kind === "made") {
		return <MadeCard call={call} plan={told.plan} steps={told.steps} yours={told.yours} />;
	}

	if (told.kind === "changed") {
		return (
			<PlanCard call={call} plan={told.plan} said={t("planChanged")}>
				<div className={styles["changes"]}>
					<Changed names={told.added} tone="done" what={t("added")} />
					<Changed names={told.edited} what={t("edited")} />
					<Changed names={told.skipped} tone="you" what={t("skipped")} />
					{told.why === undefined ? null : <span className={styles["quiet"]}>{t("whyChanged", told.why)}</span>}
				</div>
			</PlanCard>
		);
	}

	if (told.kind === "sentBack") {
		return <SentBackLine said={told.said} title={told.title} who={told.by} />;
	}

	if (told.finished) {
		return <FinishedCard call={call} plan={told.plan} />;
	}

	if (!told.fresh) {
		return null;
	}

	return told.status === "doing" ? (
		<StartedLine call={call} plan={told.plan} step={told.step} title={told.title} />
	) : (
		<StepLine status={told.status} title={told.title} />
	);
}

/** Gone once the step ended: its end then has a line of its own. */
function StartedLine({
	call,
	plan,
	step,
	title,
}: CardProps & Pick<Step, "title"> & { readonly step: string }): ReactNode {
	const hold = useThing(PlanKind, call.session, plan, ["steps"]);
	const now = hold.kind === "ready" ? hold.held.data.steps.find(({ id }) => id === step) : undefined;

	return now?.status === "doing" ? <StepLine again={(now.round ?? 1) > 1} status="doing" title={title} /> : null;
}

function StepLine({
	status,
	title,
	again = false,
}: Pick<Step, "status" | "title"> & { readonly again?: boolean }): ReactNode {
	const t = useWords();

	const line = {
		todo: "stepTodo",
		doing: "stepDoing",
		stuck: "stepStuck",
		done: "stepDone",
		skipped: "stepSkipped",
	} as const;

	return (
		<div className={styles["moment"]} data-plan-moment={status}>
			<StepIcon status={status} />
			{t(again ? "stepAgain" : line[status], title)}
		</div>
	);
}

function MadeCard({
	steps,
	yours,
	...props
}: CardProps & { readonly steps: number; readonly yours: number }): ReactNode {
	const t = useWords();
	const hold = useThing(PlanKind, props.call.session, props.plan, ["script"]);
	const scripted = hold.kind === "ready" && hold.held.data.script !== null;
	const made = t("newPlan", steps, yours);

	return <PlanCard {...props} said={scripted ? `${made}. ${t("aScriptRuns")}` : made} />;
}

function SentBackLine({
	title,
	said,
	who,
}: {
	readonly title: string;
	readonly said: string;
	readonly who: Who | undefined;
}): ReactNode {
	const t = useWords();
	const me = useMeHere();

	return (
		<>
			<div className={styles["moment"]} data-plan-moment="sent-back">
				<StepIcon status="todo" yours />
				{who === undefined || who.person === me.person
					? t("youSentBack", title)
					: t("theySentBack", who.name, title)}
			</div>
			{said === "" ? null : <div className={styles["words"]}>{said}</div>}
		</>
	);
}

/** What the call did: its kept subject, else its answer or what it says of itself while its script still runs. */
function toldBy({ subject, output, details }: ItemCall): Told | undefined {
	let said: unknown = subject?.["told"] ?? (details as { told?: unknown } | undefined)?.told;

	if (said === undefined && output !== undefined) {
		try {
			said = (JSON.parse(output) as { told?: unknown }).told;
		} catch {
			return undefined;
		}
	}

	return checkValue(Told, said) === undefined ? (said as Told) : undefined;
}

interface CardProps {
	readonly call: ItemCall;
	readonly plan: PlanId;
}

function PlanCard({
	call,
	plan,
	said,
	children,
}: CardProps & { readonly said: string; readonly children?: ReactNode }): ReactNode {
	const t = useWords();
	const hold = useThing(PlanKind, call.session, plan, ["name"]);
	const side = useSessionSide();
	const links = useLinks();

	if (hold.kind === "loading") {
		return null;
	}

	const open = () => {
		if (side === undefined) {
			links.open({ kind: "thing", workspace: call.session, thing: plan });
		} else {
			side.open(plan);
		}
	};

	return (
		<div className={styles["card"]} data-plan-card="">
			<div className={styles["cardHead"]}>
				<span aria-hidden="true" className={styles["cardIcon"]}>
					<PlanIcon />
				</span>
				<div className={styles["cardWords"]}>
					<span className={styles["strong"]}>{hold.kind === "ready" ? hold.held.data.name : t("plan")}</span>
					<span className={styles["quiet"]}>{said}</span>
				</div>
				{hold.kind === "ready" ? (
					<Button density="compact" hierarchy="tertiary" onClick={open}>
						{t("open")}
					</Button>
				) : (
					<span className={styles["quiet"]}>{t("notAvailable")}</span>
				)}
			</div>
			{children}
		</div>
	);
}

function Changed({
	what,
	tone,
	names: { first, more },
}: {
	readonly what: string;
	readonly tone?: "done" | "you";
	readonly names: { readonly first: readonly string[]; readonly more: number };
}): ReactNode {
	const t = useWords();

	return first.length === 0 ? null : (
		<span>
			<b data-tone={tone}>{what}</b> {first.join(", ")}
			{more === 0 ? null : t("more", more)}
		</span>
	);
}

function FinishedCard({ call, plan }: CardProps): ReactNode {
	const t = useWords();
	const hold = useThing(PlanKind, call.session, plan, ["steps"]);
	const steps = hold.kind === "ready" ? hold.held.data.steps : [];
	const started = Math.min(...steps.map((step) => step.startedAt ?? step.endedAt ?? Number.POSITIVE_INFINITY));

	// A step added since opened the plan again: its results then stand in the card of the next end.
	if (!isFinished(steps) || steps.length === 0) {
		return <PlanCard call={call} plan={plan} said={t("done")} />;
	}

	return (
		<PlanCard call={call} plan={plan} said={t("planFinished", ended(steps, t), took(finishedAt(steps) - started, t))}>
			<ul className={styles["results"]}>
				{steps.map((step) => (
					<Result key={step.id} step={step} />
				))}
			</ul>
		</PlanCard>
	);
}

function Result({ step }: { readonly step: Step }): ReactNode {
	const t = useWords();
	const words = resultOf(step, useMeHere(), t);

	return (
		<li className={styles["result"]}>
			<StepIcon status={step.status} yours={step.yours} />
			<span>
				{step.title}
				{words === undefined ? null : <span className={styles["quiet"]}>{words}</span>}
			</span>
		</li>
	);
}

/** A person's answer to their step, as the message it reached the agent in. */
export function AnsweredLine({ entry }: EntryRendererProps<Answered>): ReactNode {
	const t = useWords();
	const me = useMeHere();

	// An entry's data is only typed by its kind, never checked.
	if (checkValue(Answered, entry.data) !== undefined) {
		return null;
	}

	const { title, did, said, by } = entry.data;
	const other = by === undefined || by.person === me.person ? undefined : by.name;
	const mine = t(did ? "youDid" : "youCannot", title);

	return (
		<div className={styles["moment"]} data-plan-answered={did}>
			<StepIcon status={did ? "todo" : "stuck"} yours={did} />
			<span>
				{other === undefined ? mine : t(did ? "theyDid" : "theyCannot", other, title)}
				{said === undefined || said === "" ? null : <span className={styles["quiet"]}>{said}</span>}
			</span>
		</div>
	);
}
