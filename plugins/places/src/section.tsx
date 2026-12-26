import type { JSX, ReactNode } from "react";
import styles from "./places.module.css";

/** A titled part of the place's page, its buttons at the end of the title's line. */
export function Section({
	title,
	actions,
	className = "",
	children,
}: {
	readonly title: string;
	readonly actions?: ReactNode;
	readonly className?: string | undefined;
	readonly children: ReactNode;
}): JSX.Element {
	return (
		<section className={className}>
			<div className={styles["sectionHead"]}>
				<h2>{title}</h2>
				<div className={styles["sectionActions"]}>{actions}</div>
			</div>
			{children}
		</section>
	);
}
