// The focus in place of the sidebar: the goal on a paper, and the parked sessions as a stack under it. On a phone the
// paper is above the chat.
import { useAction, useMessages, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, type RefCallback, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { type DeskHere, useDesk } from "./desk-here.ts";
import styles from "./focus.module.css";
import { type FocusHere, type SetFocus, useFocus, useParking, useTimeLeft } from "./focus-here.ts";
import { InkButton } from "./focus-page.tsx";
import { openPickUp, ParkedRoute } from "./focus-routes.ts";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { lookOf } from "./todo.tsx";

const MORE_MS = 10 * 60_000;

/** Covers the sidebar it is drawn in while the person focuses. */
export function FocusOver(): ReactNode {
	const { place, ref } = usePlaceIn("[data-coding-sidebar], [data-coding-drawer-kept]", styles["over"]);
	const [here, set] = useFocus();
	const desk = useDesk();

	return (
		<>
			{here === undefined ? null : <span hidden ref={ref} />}
			{here === undefined || desk === undefined || place === undefined
				? null
				: createPortal(
						<nav aria-label={textOf(here.goal.parts)} className={styles["side"]} data-focus-side="">
							<Goal desk={desk} here={here} set={set} />
							<Stack />
						</nav>,
						place,
					)}
		</>
	);
}

/** An element of our own at the end of the nearest `around` of `ref`'s element, or at its start. */
function usePlaceIn(
	around: string,
	className: string | undefined,
	where: "append" | "prepend" = "append",
): { readonly place: Element | undefined; readonly ref: RefCallback<Element> } {
	const [place, setPlace] = useState<Element>();

	const ref = useCallback(
		(at: Element | null) => {
			const outer = at?.closest(around);

			if (outer === null || outer === undefined) {
				return undefined;
			}

			const made = document.createElement("div");
			made.className = className ?? "";
			outer[where](made);
			setPlace(made);

			return () => {
				made.remove();
				setPlace(undefined);
			};
		},
		[around, className, where],
	);

	return { place, ref };
}

interface GoalProps {
	readonly desk: DeskHere;
	readonly here: FocusHere;
	readonly set: SetFocus;
}

function Goal({ desk, here, set }: GoalProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const parking = useParking();
	const { focus, goal } = here;
	const isUp = useTimeLeft(focus)?.minutes === 0;

	const end = async (isReached: boolean) => {
		const done = await acting.run(async (context) => {
			if (isReached) {
				await desk.send.finish({ id: goal.id, done: true }, context);
			}

			await set(null, context);
		});

		if (done.kind === "done" && (parking?.parked.length ?? 0) > 0) {
			openPickUp(isReached ? { reached: textOf(goal.parts) } : {});
		}
	};

	return (
		<section className={`${paper["paper"] ?? ""} ${styles["goal"] ?? ""}`} data-focus-goal="">
			<h1>{textOf(goal.parts)}</h1>
			<GoalSteps desk={desk} here={here} />
			<Time here={here} />
			{acting.error === undefined ? null : <small role="alert">{acting.error}</small>}
			<span className={styles["inkActs"]}>
				<InkButton disabled={acting.pending} onClick={() => void end(true)}>
					{t("itIsDone")}
				</InkButton>
				{isUp ? (
					<InkButton
						disabled={acting.pending}
						onClick={() =>
							void acting.run(async (context) => set({ ...focus, until: Date.now() + MORE_MS }, context))
						}
					>
						{t("moreMinutes")}
					</InkButton>
				) : null}
				<InkButton disabled={acting.pending} onClick={() => void end(false)}>
					{t("stop")}
				</InkButton>
			</span>
		</section>
	);
}

function GoalSteps({ desk, here: { goal } }: Omit<GoalProps, "set">): ReactNode {
	const { t } = useMessages(messages);
	const planning = useAction();
	const current = goal.steps.find(({ done }) => !done);

	const flip = (step: Step) => {
		const steps = goal.steps.map((each) => (each.id === step.id ? { ...each, done: !step.done } : each));
		void planning.run(async (context) => desk.send.plan({ id: goal.id, steps }, context));
	};

	return goal.steps.length === 0 ? null : (
		<ul className={styles["steps"]}>
			{goal.steps.map((step) => (
				<li data-step={lookOf(step, current)} key={step.id}>
					<input
						aria-label={t("finish", step.text.slice(0, 80))}
						checked={step.done}
						className={styles["dot"]}
						disabled={planning.pending}
						onChange={() => {
							flip(step);
						}}
						type="checkbox"
					/>
					<span>{step.text}</span>
				</li>
			))}
		</ul>
	);
}

function Time({ here: { focus } }: Pick<GoalProps, "here">): ReactNode {
	const { t } = useMessages(messages);
	const left = useTimeLeft(focus);

	return left === undefined ? null : (
		<div className={styles["time"]} data-time-left={left.minutes}>
			<progress max={1} value={left.gone} />
			<span>{left.minutes === 0 ? t("timeIsUp") : t("minutesLeft", left.minutes)}</span>
		</div>
	);
}

function Stack(): ReactNode {
	const { t } = useMessages(messages);
	const href = useModalRouteHref();
	const count = useParking()?.parked.length ?? 0;

	return count === 0 ? null : (
		<a className={styles["stack"]} data-count={Math.min(count, 3)} data-focus-stack="" href={href(ParkedRoute)}>
			<span>
				<b>{t("sessionsParked", count)}</b>
				<small>{t("eachWithNote")}</small>
			</span>
		</a>
	);
}

/** The goal on one line above the chat, for a phone. */
export function GoalAbove(): ReactNode {
	const narrow = useNarrowViewport();
	const [here] = useFocus();
	const { place, ref } = usePlaceIn("[data-coding-session]", styles["aboveChat"], "prepend");

	return !narrow || here === undefined ? null : (
		<>
			<span hidden ref={ref} />
			{place === undefined ? null : createPortal(<Above here={here} />, place)}
		</>
	);
}

function Above({ here }: Pick<GoalProps, "here">): ReactNode {
	const { t } = useMessages(messages);
	const left = useTimeLeft(here.focus);
	const step = here.goal.steps.find(({ done }) => !done);

	return (
		<div className={`${paper["paper"] ?? ""} ${styles["above"] ?? ""}`} data-goal-above="">
			<b>{textOf(here.goal.parts)}</b>
			{left === undefined ? null : <span>{left.minutes === 0 ? t("timeIsUp") : t("minutes", left.minutes)}</span>}
			{step === undefined ? null : <small>{step.text}</small>}
		</div>
	);
}
