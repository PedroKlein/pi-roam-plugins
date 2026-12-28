// A check in one line: the command, and what it has to print for a run to start.
import { InlineCode } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import type { Checking } from "../contract.ts";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

export function CheckLine({ check: { command, changed } }: { readonly check: Checking }): ReactNode {
	const t = useWords();

	return (
		<p className={styles["codes"]} data-routine-check="">
			<InlineCode>{command}</InlineCode>
			<span>{t(changed ? "checksPrintsNew" : "checksPrints")}</span>
		</p>
	);
}
