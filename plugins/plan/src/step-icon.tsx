import { CheckIcon, CloseIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Step } from "../contract.ts";
import { YoursIcon } from "./icons.tsx";
import styles from "./plan.module.css";

type Look = Pick<Step, "status"> & { readonly yours?: boolean };

/** A step's state as a mark; its words stand beside it. */
export function StepIcon({ status, yours = false }: Look): ReactNode {
	if (yours && (status === "todo" || status === "done")) {
		return (
			<span aria-hidden="true" className={styles["person"]}>
				<YoursIcon />
			</span>
		);
	}

	return (
		<span aria-hidden="true" className={styles["mark"]} data-status={status}>
			{status === "done" ? <CheckIcon /> : null}
			{status === "stuck" ? <CloseIcon /> : null}
		</span>
	);
}
