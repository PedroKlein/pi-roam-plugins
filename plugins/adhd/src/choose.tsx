import { Button } from "@earendil-works/elanor-react";
import { Menu, usePopup } from "@earendil-works/pi-roam/v1/web";
import type { ReactElement, ReactNode } from "react";
import styles from "./focus.module.css";

/** A menu to choose one of `items` from. */
export function Choose<Id extends string | number>(props: {
	readonly label: ReactNode;
	readonly title?: string;
	readonly items: readonly { readonly id: Id; readonly name: string; readonly line?: string }[];
	readonly onChoose: (id: Id) => void;
	/** What opens it, where that is no plain button. */
	readonly trigger?: ReactElement;
}): ReactNode {
	const { label, title, items, onChoose, trigger } = props;
	const menu = usePopup();

	return (
		<Menu.Root popup={menu}>
			<Menu.Trigger
				aria-label={title}
				render={trigger ?? <Button className={styles["choose"]} hierarchy="tertiary" />}
			>
				{label}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup className={styles["chooseFrom"]}>
						{items.map(({ id, name, line }) => (
							<Menu.Item
								key={id}
								onClick={() => {
									onChoose(id);
								}}
							>
								<span>
									{name}
									{line === undefined ? null : <small>{line}</small>}
								</span>
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
