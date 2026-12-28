// One run in a routine's history, which opens its session.
import { Button } from "@earendil-works/elanor-react";
import { useAction, useLinks } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Run, Walk } from "../contract.ts";
import { Marks } from "./marks.tsx";
import type { HeldRules } from "./routine-page.tsx";
import styles from "./routines.module.css";
import { StateIcon } from "./state-icon.tsx";
import { dayOf, dollars, runWords, useWords } from "./words.ts";

const MINUTE = 60_000;

export function RunRow({
	run,
	held,
	href,
	walk,
}: {
	readonly run: Run;
	readonly held: HeldRules;
	readonly href: string | undefined;
	/** Its steps, when it does several. */
	readonly walk: Walk | undefined;
}): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const links = useLinks();
	const [shown, setShown] = useState(false);
	const halt = held.can.run?.halt;
	const { state, why, startedAt, endedAt, workedMs, cost, values, branch, copy } = run;

	const open = endedAt === 0 && walk !== undefined;
	const at = open ? lastOf(walk) : undefined;

	const inside = (
		<>
			<StateIcon state={state} />
			<span className={styles["grow"]}>
				<b>{at === undefined || walk === undefined ? runWords(run, t) : t("atStep", at.name, at.step, walk.of)}</b>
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
		<li data-routine-run-state={state}>
			<div className={styles["runRow"]}>
				{href === undefined || walk !== undefined ? (
					<div className={styles["row"]}>{inside}</div>
				) : (
					<a className={styles["row"]} href={href}>
						{inside}
					</a>
				)}
				{walk === undefined || open ? null : (
					<Button
						aria-expanded={shown}
						data-routine-show-steps=""
						hierarchy="tertiary"
						onClick={() => {
							setShown(!shown);
						}}
					>
						{t("steps")}
					</Button>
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
			</div>
			{walk !== undefined && (open || shown) ? (
				<Marks hrefOf={(workspace) => links.href({ kind: "workspace", workspace })} walk={walk} />
			) : null}
		</li>
	);
}

/** Where `walk` is, with how many different steps it got to. */
function lastOf({ marks }: Walk): { readonly name: string; readonly step: number } | undefined {
	const last = marks.at(-1);

	return last && { name: last.name, step: last.at + 1 };
}
