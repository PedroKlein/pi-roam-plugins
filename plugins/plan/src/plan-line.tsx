// The line under the message box: where the session's plan stands, in one line that opens the plan.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ChevronRightIcon, StopCircleIcon, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Step } from "../contract.ts";
import { send } from "./acts.ts";
import { type Me, useMeHere } from "./me.ts";
import { type OwnPlan, useOwnPlan } from "./own-plan.ts";
import styles from "./plan.module.css";
import { StepIcon } from "./step-icon.tsx";
import { finishedAt, freeSteps, isClosed, isOpen, isSplit, partsOf } from "./steps.ts";
import { countsOf, ended, useWords, type Words } from "./words.ts";

const LINE_READ = ["name", "steps"] as const;

/** How long after the plan's end the run that ended it may still speak; a later one takes the line away. */
const LAST_WORDS_MS = 5 * 60_000;

export function PlanLine({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<SessionLine conversation={conversation} session={session} />
	);
}

interface Where {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

function SessionLine(where: Where): ReactNode {
	const own = useOwnPlan(where.session, LINE_READ);
	const main = useMainConversation(where.session);

	return own !== undefined && main.kind === "ready" && main.main === where.conversation ? (
		<Line {...own} {...where} />
	) : null;
}

function Line({ session, conversation, plan, held }: Where & OwnPlan<typeof LINE_READ>): ReactNode {
	const t = useWords();
	const agent = useSessionAgent(session, ["conversations"]);
	const side = useSessionSide();
	const links = useLinks();
	const host = useHost();
	const action = useAction();
	const me = useMeHere();
	const { name, steps } = held.data;

	if (agent.kind !== "ready") {
		return null;
	}

	const { conversations } = agent.held.data;
	const run = conversations.rows.find((each) => each.conversation === conversation);
	const running = conversations.rows.some((each) => each.run.kind === "busy");
	const told = stateOf(steps, running, me);

	if (told.kind === "done" && run !== undefined && movedOn(run, finishedAt(steps))) {
		return null;
	}

	const words = {
		now: t("now"),
		you: told.kind === "you" && me.leaves(told.step) ? t("theirStep", told.step.who?.name ?? "") : t("yourStep"),
		stuck: t("stuck"),
		stopped: t("stoppedAt"),
		done: t("done"),
	}[told.kind];

	const open = () => {
		if (side === undefined) {
			links.open({ kind: "thing", workspace: session, thing: plan });
		} else {
			side.open(plan);
		}
	};

	const progress = told.kind === "done" ? undefined : progressOf(told.step, t);
	const waits = steps.some((step) => step.review === true && step.request !== undefined);
	const scripted = run?.run.kind === "busy" && (waits || steps.some((step) => partsOf(step).some(isOpen)));

	return (
		<>
			<div className={styles["line"]} data-plan-line={told.kind}>
				<button aria-label={t("openPlan")} className={styles["lineOpen"]} onClick={open} type="button">
					<LineIcon kind={told.kind} />
					<span className={styles["lineParts"]}>
						<span className={styles["linePart"]}>
							<b>{words}</b>
							<span className={styles["cut"]}>{told.kind === "done" ? name : titleOf(told.step)}</span>
							{progress === undefined ? null : <span className={styles["quiet"]}>{progress}</span>}
							{told.kind === "stopped" && progress === undefined && run !== undefined ? (
								<TimeAgo at={run.lastActivityAt} className={styles["quiet"]} />
							) : null}
							{told.kind === "done" ? <span className={styles["quiet"]}>{ended(steps, t)}</span> : null}
						</span>
						{told.kind === "now" && told.next !== undefined && progress === undefined ? (
							<span className={styles["linePart"]} data-next="">
								<span className={styles["quiet"]}>{t("next")}</span>
								<span className={`${styles["quiet"] ?? ""} ${styles["cut"] ?? ""}`}>{told.next.title}</span>
							</span>
						) : null}
					</span>
					<span className={styles["quiet"]}>{t("count", steps.filter(isClosed).length, steps.length)}</span>
					<ChevronRightIcon />
				</button>
				{told.kind === "stopped" ? (
					<Button
						data-plan-continue=""
						hierarchy="secondary"
						onClick={() =>
							void action.run(async (context) =>
								send(host, { session, conversation }, t("continueMessage"), context),
							)
						}
						pending={action.pending}
					>
						{t("continue")}
					</Button>
				) : null}
			</div>
			{scripted ? <p className={styles["lineNote"]}>{t("readsLater")}</p> : null}
		</>
	);
}

function progressOf(step: Step, t: Words): string | undefined {
	const { done, all } = countsOf(step);

	if (!isSplit(step) || partsOf(step).length === 0) {
		return undefined;
	}

	return (step.round ?? 1) > 1 ? t("round", step.round ?? 1) : t("count", done, all);
}

function titleOf(step: Step): string {
	const { title, status, note } = step;

	return !isSplit(step) && status === "stuck" && note !== undefined ? `${title}: ${note}` : title;
}

type LineState =
	| { readonly kind: "done" }
	| { readonly kind: "now"; readonly step: Step; readonly next: Step | undefined }
	| { readonly kind: "you" | "stuck" | "stopped"; readonly step: Step };

function stateOf(steps: readonly Step[], running: boolean, me: Me): LineState {
	const free = freeSteps(steps);
	const doing = steps.find((step) => step.status === "doing");
	const stuck = steps.find((step) => step.status === "stuck");
	const step = doing ?? free.find((each) => !each.yours) ?? free.find((each) => !me.leaves(each)) ?? free[0];

	if (stuck !== undefined && !(running && doing !== undefined)) {
		return { kind: isSplit(stuck) && !running ? "stopped" : "stuck", step: stuck };
	}

	if (step === undefined) {
		return { kind: "done" };
	}

	if (step.yours && step.status === "todo") {
		return { kind: "you", step };
	}

	return running
		? { kind: "now", step, next: steps.find((each) => each.status === "todo" && !each.yours && each !== step) }
		: { kind: "stopped", step };
}

interface Run {
	readonly run: { readonly kind: string; readonly work?: { readonly startedAt: number } };
	readonly lastActivityAt: number;
}

function movedOn({ run, lastActivityAt }: Run, finished: number): boolean {
	return (run.work?.startedAt ?? 0) > finished || lastActivityAt > finished + LAST_WORDS_MS;
}

function LineIcon({ kind }: { readonly kind: LineState["kind"] }): ReactNode {
	switch (kind) {
		case "stopped":
			return (
				<span aria-hidden="true" className={styles["person"]} data-quiet="">
					<StopCircleIcon />
				</span>
			);
		case "you":
			return <StepIcon status="todo" yours />;
		case "stuck":
			return <StepIcon status="stuck" />;
		case "done":
			return <StepIcon status="done" />;
		case "now":
			return <StepIcon status="doing" />;
	}
}
