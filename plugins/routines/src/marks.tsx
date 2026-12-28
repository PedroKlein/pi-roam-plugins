// How each step of a run went, under the run in a routine's history.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ReactNode } from "react";
import type { Walk } from "../contract.ts";
import styles from "./routines.module.css";
import { StateIcon } from "./state-icon.tsx";
import { stateWords, useWords } from "./words.ts";

export function Marks({
	walk,
	hrefOf,
}: {
	readonly walk: Walk;
	readonly hrefOf: (session: WorkspaceId) => string;
}): ReactNode {
	const t = useWords();

	return (
		<ol className={styles["marks"]} data-routine-marks={walk.marks.length}>
			{walk.marks.map(({ name, state, session, note }, at) => {
				const inside = (
					<>
						<StateIcon state={state} />
						<span className={styles["grow"]}>
							<b>{name}</b>
							<span className={styles["quiet"]}>{note === "" ? stateWords(state, t) : note}</span>
						</span>
					</>
				);

				return (
					<li data-routine-mark={state} key={`${String(at)} ${name}`}>
						{session === null ? (
							<div className={styles["mark"]}>{inside}</div>
						) : (
							<a className={styles["mark"]} href={hrefOf(session)}>
								{inside}
							</a>
						)}
					</li>
				);
			})}
		</ol>
	);
}
