// What a person does from a message of the tree.
import { ChatBubbleIcon, EditIcon, Menu, OpenInNewIcon, TitleIcon } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import { BranchIcon } from "./icons.tsx";
import styles from "./tree.module.css";
import { useWords } from "./words.ts";

export type TurnAct = "switch" | "before" | "after" | "session" | "name";

interface TurnMenuProps {
	readonly acts: readonly TurnAct[];
	readonly onPick: (act: TurnAct) => void;
}

export function TurnMenu({ acts, onPick }: TurnMenuProps): ReactNode {
	const t = useWords();

	const said: Readonly<Record<TurnAct, { Icon: ComponentType; label: string; hint?: string }>> = {
		switch: { Icon: ChatBubbleIcon, label: t("switchTo"), hint: t("switchToHint") },
		before: { Icon: EditIcon, label: t("edit"), hint: t("editHint") },
		after: { Icon: BranchIcon, label: t("after"), hint: t("afterHint") },
		session: { Icon: OpenInNewIcon, label: t("openSession"), hint: t("openSessionHint") },
		name: { Icon: TitleIcon, label: t("name") },
	};

	return (
		<Menu.Portal>
			<Menu.Positioner align="end" sideOffset={2}>
				<Menu.Popup>
					{acts.map((act) => {
						const { Icon, label, hint } = said[act];

						return (
							<Menu.Item
								data-tree-act={act}
								key={act}
								onClick={() => {
									onPick(act);
								}}
								icon={<Icon />}
							>
								<span className={styles["act"]}>
									<span>{label}</span>
									{hint === undefined ? null : <span className={styles["quiet"]}>{hint}</span>}
								</span>
							</Menu.Item>
						);
					})}
				</Menu.Popup>
			</Menu.Positioner>
		</Menu.Portal>
	);
}
