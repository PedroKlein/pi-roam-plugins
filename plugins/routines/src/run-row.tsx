// One run in a routine's history, which opens its session.
import { Button } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Run } from "../contract.ts";
import type { HeldRules } from "./routine-page.tsx";
import styles from "./routines.module.css";
import { StateIcon } from "./state-icon.tsx";
import { dayOf, dollars, runWords, useWords } from "./words.ts";

const MINUTE = 60_000;

export function RunRow({
	run,
	held,
	href,
}: {
	readonly run: Run;
	readonly held: HeldRules;
	readonly href: string | undefined;
}): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const halt = held.can.run?.halt;
	const { state, why, startedAt, endedAt, workedMs, cost, values, branch, copy } = run;

	const inside = (
		<>
			<StateIcon state={state} />
			<span className={styles["grow"]}>
				<b>{runWords(run, t)}</b>
				<span className={styles["quiet"]}>
					{[why, dayOf(startedAt), ...values.map(({ value }) => value)].join(", ")}
				</span>
				{branch === "" ? null : <span className={styles["quiet"]}>{t("onBranch", branch)}</span>}
				{copy?.left === true ? <span className={styles["quiet"]}>{t("leftIn", copy.tree)}</span> : null}
			</span>
			{state === "waiting" ? null : (
				<>
					<span className={styles["figure"]}>{t("minutes", Math.round(workedMs / MINUTE))}</span>
					<span className={styles["figure"]}>{dollars(cost)}</span>
				</>
			)}
		</>
	);

	return (
		<li className={styles["runRow"]} data-routine-run-state={state}>
			{href === undefined ? (
				<div className={styles["row"]}>{inside}</div>
			) : (
				<a className={styles["row"]} href={href}>
					{inside}
				</a>
			)}
			{endedAt === 0 && halt !== undefined ? (
				<Button
					data-routine-stop=""
					hierarchy="tertiary"
					onClick={() => void action.run(async (context) => halt({ run: run.run }, context))}
					pending={action.pending}
				>
					{t("stop")}
				</Button>
			) : null}
		</li>
	);
}
