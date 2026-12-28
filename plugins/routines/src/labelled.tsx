import { type ReactNode, useId } from "react";
import styles from "./routines.module.css";

/** A field with its label above and a hint below. */
export function Labelled({
	label,
	hint,
	children,
}: {
	readonly label: string;
	readonly hint?: string;
	readonly children: (id: string) => ReactNode;
}): ReactNode {
	const id = useId();

	return (
		<div className={styles["labelled"]}>
			<label htmlFor={id}>{label}</label>
			{children(id)}
			{hint === undefined ? null : <p className={styles["quiet"]}>{hint}</p>}
		</div>
	);
}
