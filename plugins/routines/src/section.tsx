import type { ReactNode } from "react";
import styles from "./routines.module.css";

/** A titled part of a page, its buttons at the end of the title's line. */
export function Section({
	title,
	actions,
	children,
}: {
	readonly title: string;
	readonly actions?: ReactNode;
	readonly children: ReactNode;
}): ReactNode {
	return (
		<section>
			<div className={styles["sectionHead"]}>
				<h2>{title}</h2>
				{actions}
			</div>
			{children}
		</section>
	);
}
