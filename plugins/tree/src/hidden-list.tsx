// The branches someone hid, under the tree, with the way back for each.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { ChatTree } from "./chat-tree.ts";
import styles from "./tree.module.css";
import { saidBy, sentAt, useWords } from "./words.ts";

export function HiddenList({ chat: { tree, held, move } }: { readonly chat: ChatTree }): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const [isOpen, setOpen] = useState(false);

	if (tree.hidden.length === 0) {
		return null;
	}

	return (
		<section className={styles["hidden"]} data-tree-hidden="">
			<div>
				<span>{t("hiddenCount", tree.hidden.length)}</span>
				<Button
					aria-expanded={isOpen}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setOpen(!isOpen);
					}}
				>
					{t(isOpen ? "close" : "show")}
				</Button>
			</div>
			{isOpen
				? tree.hidden.map(({ node, messages, at }) => (
						<div key={node.branch.conversation}>
							<span>
								<span className={styles["said"]}>{node.branch.name ?? saidBy(node, t)}</span>
								<span className={styles["quiet"]}>{t("hiddenAt", messages, sentAt(at, t))}</span>
							</span>
							{move === undefined ? null : (
								<Button
									density="compact"
									disabled={action.pending}
									hierarchy="tertiary"
									onClick={() =>
										void action.run(async (context) =>
											held.can.configure?.hide(
												{ conversation: node.branch.conversation, hidden: false },
												context,
											),
										)
									}
								>
									{t("bringBack")}
								</Button>
							)}
						</div>
					))
				: null}
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</section>
	);
}
