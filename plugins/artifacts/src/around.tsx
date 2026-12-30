// What an artifact's page has around it: its pages by name, its tools, and whose view one sees.
import type { ReactNode } from "react";
import type { FollowingProps, TabsProps } from "../share/web.tsx";
import styles from "./around.module.css";
import { useRoom } from "./room.tsx";

export function Tabs({ label, tabs, shown, onChoose }: TabsProps): ReactNode {
	return tabs.length < 2 ? null : (
		<nav aria-label={label} className={styles["pages"]}>
			{tabs.map(({ id, title, isApart = false }) => (
				<button
					aria-current={id === shown ? "page" : undefined}
					data-apart={isApart || undefined}
					key={id}
					onClick={() => {
						onChoose(id);
					}}
					type="button"
				>
					{title}
				</button>
			))}
		</nav>
	);
}

export function Tools({ children }: { readonly children: ReactNode }): ReactNode {
	return (
		<div className={styles["tools"]} role="toolbar">
			{children}
		</div>
	);
}

export function Following({ who, text, children }: FollowingProps): ReactNode {
	const { people } = useRoom();
	const color = people.colorOf(who);

	return (
		<>
			<div className={styles["frame"]} style={{ borderColor: color }} />
			<div className={styles["following"]} style={{ background: color }}>
				{text}
				{children}
			</div>
		</>
	);
}
