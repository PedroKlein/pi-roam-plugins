// A thread's report in the coordinator's chat, under its name: the answer, folded while long, and the way to the thread.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button } from "@earendil-works/elanor-react";
import { useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import type { ReportData } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";

const LONG = 400;

const STATES = { asks: "asksPerson", failed: "failed", stopped: "stopped" } as const;

export function ReportCard({ entry }: EntryRendererProps<ReportData>): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { session, outcome, answer } = entry.data;
	const isLong = answer.length > LONG;
	const [open, setOpen] = useState(false);

	return (
		<div className={styles["report"]} data-folded={isLong && !open ? "" : undefined} data-report={outcome}>
			<Markdown text={answer} />
			<div className={styles["reportFoot"]}>
				{outcome === "answered" ? null : <strong>{t(STATES[outcome])}</strong>}
				<a href={links.href({ kind: "workspace", workspace: session })}>{t("openThread")}</a>
				{isLong ? (
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							setOpen(!open);
						}}
					>
						{t(open ? "showLess" : "showAll")}
					</Button>
				) : null}
			</div>
		</div>
	);
}
