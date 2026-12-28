import {
	CheckIcon,
	CloseIcon,
	ErrorIcon,
	HistoryIcon,
	RefreshIcon,
	StopCircleIcon,
	UndoIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import styles from "./routines.module.css";
import { type State, stateWords, useWords } from "./words.ts";

const ICONS: Record<State, typeof CheckIcon> = {
	none: HistoryIcon,
	waiting: HistoryIcon,
	starting: RefreshIcon,
	running: RefreshIcon,
	asks: ErrorIcon,
	done: CheckIcon,
	nothing: CheckIcon,
	failed: CloseIcon,
	stopped: StopCircleIcon,
	paused: ErrorIcon,
	back: UndoIcon,
};

/** How a run, or the last one of a routine, stands. */
export function StateIcon({ state }: { readonly state: State }): ReactNode {
	const t = useWords();
	const Icon = ICONS[state];

	return (
		<span aria-label={stateWords(state, t)} className={styles["state"]} data-state={state} role="img">
			<Icon />
		</span>
	);
}
