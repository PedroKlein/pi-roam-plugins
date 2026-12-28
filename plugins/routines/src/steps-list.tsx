// The steps of a routine, to read.
import { InlineCode } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import type { Blank, Level, Step } from "../contract.ts";
import { Filled } from "./filled.tsx";
import { levelWords } from "./level-words.ts";
import styles from "./routines.module.css";
import { TIMES } from "./walk.ts";
import { useWords, type Words } from "./words.ts";

/** `whole` shows all that an agent is told, which a person reads before they turn it on. */
export function StepsList({
	steps,
	level,
	blanks,
	whole = false,
}: {
	readonly steps: readonly Step[];
	/** Of a step that has none of its own. */
	readonly level: Level;
	readonly blanks: readonly Blank[];
	readonly whole?: boolean;
}): ReactNode {
	const t = useWords();

	return (
		<ol className={styles["stepList"]} data-routine-steps={steps.length}>
			{steps.map((step, at) => (
				<li key={step.name}>
					<span className={styles["initial"]}>{at + 1}</span>
					<div className={styles["grow"]}>
						<b>{step.name}</b>
						{step.kind === "agent" && whole ? (
							<p className={styles["prompt"]}>
								<Filled blanks={blanks} text={step.prompt} />
							</p>
						) : null}
						{step.kind === "command" ? (
							<p>
								<InlineCode>{step.command}</InlineCode>
							</p>
						) : null}
						<p className={styles["quiet"]}>{aboutStep(step, level, t)}</p>
					</div>
				</li>
			))}
		</ol>
	);
}

function aboutStep(step: Step, level: Level, t: Words): string {
	const { back } = step;

	if (step.kind === "approval") {
		return [t("youApprove"), ...(back === undefined ? [] : [t("mayGoBack", back)])].join(". ");
	}

	return [
		...(step.kind === "agent" ? [levelWords(step.level ?? level, t).name] : []),
		...(step.kind === "agent" && step.model !== undefined ? [step.model.model] : []),
		back === undefined ? t("elseFailed") : t("elseBack", back, step.times ?? TIMES),
	].join(". ");
}
