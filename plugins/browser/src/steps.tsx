// What was done in the browser lately, newest last, with the page's errors among it.
import type { Static } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	CloseIcon,
	EditIcon,
	ExpandMoreIcon,
	KeyboardIcon,
	LayersIcon,
	UploadFileIcon,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useRef } from "react";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./pane.module.css";

type StepRow = Static<typeof Step>;

const ICONS: Record<StepRow["kind"], JSX.Element> = {
	open: <Drawn path="M5 12h14M13 6l6 6-6 6" />,
	click: <Drawn path="M6 4l12 8-5 1.5L10 19z" />,
	fill: <EditIcon />,
	select: <ExpandMoreIcon />,
	upload: <UploadFileIcon />,
	press: <KeyboardIcon />,
	tab: <LayersIcon />,
	dialog: <ChatBubbleIcon />,
	close: <CloseIcon />,
	error: <WarningIcon />,
};

/** The last `steps` taken in the browser. */
export function Steps({ steps }: { readonly steps: readonly StepRow[] }): JSX.Element | null {
	const { t } = useMessages(messages);
	const list = useRef<HTMLOListElement>(null);
	const last = steps.at(-1)?.id;

	useEffect(() => {
		if (last !== undefined) {
			list.current?.scrollTo({ top: list.current.scrollHeight });
		}
	}, [last]);

	const text = ({ kind, label }: StepRow): string => {
		switch (kind) {
			case "open":
				return t("stepOpen", label);
			case "click":
				return t("stepClick", label);
			case "fill":
				return t("stepFill", label);
			case "select":
				return t("stepSelect", label);
			case "upload":
				return t("stepUpload", label);
			case "press":
				return t("stepPress", label);
			case "tab":
				return t("stepTab", label);
			case "dialog":
				return t("stepDialog", label);
			case "close":
				return t("stepClose");
			case "error":
				return t("stepError", label);
		}
	};

	if (steps.length === 0) {
		return null;
	}

	return (
		<section aria-label={t("steps")} className={styles["steps"]} data-browser-steps="">
			<div className={styles["stepsTitle"]}>{t("steps")}</div>
			<ol className={styles["stepList"]} ref={list}>
				{steps.map((step) => (
					<li className={styles["step"]} data-kind={step.kind} key={step.id}>
						<span aria-hidden="true" className={styles["stepIcon"]}>
							{ICONS[step.kind]}
						</span>
						<span className={styles["stepText"]} title={step.url ?? text(step)}>
							{text(step)}
						</span>
						<span className={styles["stepTime"]}>{t("time", step.at)}</span>
					</li>
				))}
			</ol>
		</section>
	);
}

/** An icon that Pi Roam's own set lacks. */
function Drawn({ path }: { readonly path: string }): JSX.Element {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="16"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth="2"
			viewBox="0 0 24 24"
			width="16"
		>
			<path d={path} />
		</svg>
	);
}
