// An artifact in the conversation, and how one opens by itself once there is something to see.
import { Button, Composer } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { type ReactNode, useEffect, useRef } from "react";
import { messages } from "../messages.ts";
import type { CardProps, OpenOnceProps } from "../share/web.tsx";
import styles from "./card.module.css";

export function Card({ name, about, icon, onOpen, actions, children }: CardProps): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["card"]}>
			<div className={styles["head"]}>
				{icon}
				<div className={styles["words"]}>
					<strong>{name}</strong>
					<span>{about}</span>
				</div>
				{actions}
				<Button hierarchy="primary" onClick={onOpen}>
					{t("open")}
				</Button>
			</div>
			{children === undefined || children === null ? null : (
				<button aria-label={t("openNamed", name)} className={styles["row"]} onClick={onOpen} type="button">
					{children}
				</button>
			)}
		</div>
	);
}

export function OpenOnce({ isReady, open }: OpenOnceProps): null {
	const actions = Composer.useActions<MentionChip>();
	const isDone = useRef(false);

	useEffect(() => {
		if (!isReady || isDone.current) {
			return;
		}

		isDone.current = true;
		const isWriting = actions.getValue().some((part) => !Composer.isChip(part) && part.trim() !== "");

		if (!isWriting && document.visibilityState === "visible") {
			open();
		}
	}, [actions, isReady, open]);

	return null;
}
