// Guide beside a setup session: how far its agent is, what is the person's turn, and how to end it.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { useEnding } from "./ending.ts";
import styles from "./guide.module.css";
import { DashIcon } from "./icons.tsx";
import { useRun } from "./run-here.ts";

export function GuideTab({ session }: SidePartProps<undefined>): ReactNode {
	const run = useRun(session);

	if (run?.tour.kind !== "gateway") {
		return null;
	}

	const { tour, step } = run;

	return (
		<div aria-live="polite" className={styles["pane"]} data-guide-step={step}>
			<Setup gateway={tour.thing} session={session} step={step} />
		</div>
	);
}

const SETUP_STEPS: readonly Step[] = ["choose", "name"];
const TODO = ["stepExplain", "stepAsk", "stepName"] as const;

function stateOf(index: number, done: number): "done" | "now" | "next" {
	if (index < done) {
		return "done";
	}

	return index === done ? "now" : "next";
}

function Setup(props: { readonly session: SessionId; readonly gateway: ThingId; readonly step: Step }): ReactNode {
	const { session, gateway, step } = props;
	const { t } = useMessages(messages);
	const { remove, open, pending, error } = useEnding(session);
	const isDone = step === "end";
	const done = isDone ? TODO.length : SETUP_STEPS.indexOf(step) + 1;

	return (
		<>
			<p className={styles["at"]}>{t("settingUp")}</p>
			<p className={styles["quiet"]}>{t("gatewayName")}</p>
			<h2>{isDone ? t("readyTitle") : t("setupTitle")}</h2>
			<ul className={styles["todo"]}>
				{TODO.map((each, index) => (
					<li data-state={stateOf(index, done)} key={each}>
						{index < done ? <CheckIcon /> : <DashIcon />}
						{t(each)}
					</li>
				))}
			</ul>
			{isDone ? null : <p className={styles["hint"]}>{t("setupHint")}</p>}
			{isDone ? (
				<p className={styles["turn"]}>
					<strong>{t("tryGateway")}</strong> {t("tryGatewayText")}
				</p>
			) : null}
			{step === "choose" ? (
				<p className={styles["turn"]}>
					<strong>{t("yourTurn")}</strong> {t("chooseTurn")}
				</p>
			) : null}
			<div className={styles["paneEnd"]}>
				{isDone ? (
					<Button data-guide-gateway="" hierarchy="primary" onClick={() => void open(gateway)} pending={pending}>
						{t("openGateway")}
					</Button>
				) : null}
				<Button data-guide-delete="" hierarchy="secondary" onClick={() => void remove("gateway")} pending={pending}>
					{isDone ? t("deleteSession") : t("stopSetup")}
				</Button>
			</div>
			<ErrorLine text={error} />
		</>
	);
}
