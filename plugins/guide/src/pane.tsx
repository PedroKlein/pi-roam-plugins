// Guide beside a setup session: how far its agent is, what is the person's turn, and how to end it.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Setup, Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { useEnding } from "./ending.ts";
import styles from "./guide.module.css";
import { DashIcon } from "./icons.tsx";
import { useRun } from "./run-here.ts";

export function GuideTab({ session }: SidePartProps<undefined>): ReactNode {
	const run = useRun(session);

	if (run === undefined || run.tour.kind === "demo") {
		return null;
	}

	const { tour, step } = run;

	return (
		<div aria-live="polite" className={styles["pane"]} data-guide-step={step}>
			<SetupPane session={session} setup={tour} step={step} />
		</div>
	);
}

const SETUP_STEPS: readonly Step[] = ["choose", "name"];

const WORDS = {
	gateway: {
		at: "settingUp",
		name: "gatewayName",
		todo: ["stepExplain", "stepAsk", "stepName"],
		hint: "setupHint",
		turn: "chooseTurn",
		ready: "readyTitle",
		next: "tryGateway",
		nextText: "tryGatewayText",
		open: "openGateway",
	},
	places: {
		at: "settingUpPlaces",
		name: "placesName",
		todo: ["stepExplainPlaces", "stepAskPlaces", "stepMakePlaces"],
		hint: "placesHint",
		turn: "placesTurn",
		ready: "placesReady",
		next: "tryPlaces",
		nextText: "tryPlacesText",
		open: "openPlaces",
	},
} as const;

function stateOf(index: number, done: number): "done" | "now" | "next" {
	if (index < done) {
		return "done";
	}

	return index === done ? "now" : "next";
}

function SetupPane(props: { readonly session: SessionId; readonly setup: Setup; readonly step: Step }): ReactNode {
	const { session, setup, step } = props;
	const words = WORDS[setup.kind];
	const { t } = useMessages(messages);
	const { remove, open, pending, error } = useEnding(session);
	const isDone = step === "end";
	const done = isDone ? words.todo.length : SETUP_STEPS.indexOf(step) + 1;

	return (
		<>
			<p className={styles["at"]}>{t(words.at)}</p>
			<p className={styles["quiet"]}>{t(words.name)}</p>
			<h2>{isDone ? t(words.ready) : t("setupTitle")}</h2>
			<ul className={styles["todo"]}>
				{words.todo.map((each, index) => (
					<li data-state={stateOf(index, done)} key={each}>
						{index < done ? <CheckIcon /> : <DashIcon />}
						{t(each)}
					</li>
				))}
			</ul>
			{isDone ? null : <p className={styles["hint"]}>{t(words.hint)}</p>}
			{isDone ? (
				<p className={styles["turn"]}>
					<strong>{t(words.next)}</strong> {t(words.nextText)}
				</p>
			) : null}
			{step === "choose" ? (
				<p className={styles["turn"]}>
					<strong>{t("yourTurn")}</strong> {t(words.turn)}
				</p>
			) : null}
			<div className={styles["paneEnd"]}>
				{isDone ? (
					<Button data-guide-open="" hierarchy="primary" onClick={() => void open(setup)} pending={pending}>
						{t(words.open)}
					</Button>
				) : null}
				<Button
					data-guide-delete=""
					hierarchy="secondary"
					onClick={() => void remove(setup.kind)}
					pending={pending}
				>
					{isDone ? t("deleteSession") : t("stopSetup")}
				</Button>
			</div>
			<ErrorLine text={error} />
		</>
	);
}
