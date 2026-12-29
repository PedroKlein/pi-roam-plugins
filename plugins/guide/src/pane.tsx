// Guide beside its own sessions: what the agent just did and why, what is the person's turn, and how to end it.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, plugin, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type SidePartProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Chapter, Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { useEnding } from "./ending.ts";
import styles from "./guide.module.css";
import { DashIcon } from "./icons.tsx";
import { useRun } from "./run-here.ts";
import { useSkip } from "./skipping.ts";
import { useStandings } from "./standing.ts";

const TreePane = plugin("pedroklein.tree").sidePart<undefined>("pane");

export function GuideTab({ session }: SidePartProps<undefined>): ReactNode {
	const run = useRun(session);

	if (run === undefined) {
		return null;
	}

	const { tour, step } = run;

	return (
		<div aria-live="polite" className={styles["pane"]} data-guide-step={step}>
			{tour.kind === "demo" ? (
				<Demo chapters={tour.chapters} session={session} step={step} />
			) : (
				<Setup gateway={tour.thing} session={session} step={step} />
			)}
		</div>
	);
}

interface DemoProps {
	readonly session: SessionId;
	readonly chapters: readonly Chapter[];
	readonly step: Step;
}

function Demo({ session, chapters, step }: DemoProps): ReactNode {
	const { t } = useMessages(messages);
	const { skip, pending, error } = useSkip(session);
	const stops = [...chapters.filter((chapter) => chapter !== "plan"), "end"];
	const at = Math.max(1, stops.indexOf(step) + 1);
	const place = <p className={styles["at"]}>{t("stepOf", at, stops.length)}</p>;

	if (step === "end") {
		return (
			<>
				{place}
				<DemoEnd chapters={chapters} session={session} />
			</>
		);
	}

	if (step !== "ask" && step !== "guard") {
		return (
			<>
				{place}
				<h2>{t("workingTitle")}</h2>
				<p>{t("workingText")}</p>
			</>
		);
	}

	const text = step === "guard" && !chapters.includes("plan") ? "guardTextAlone" : (`${step}Text` as const);

	return (
		<>
			{place}
			<p className={styles["quiet"]}>{t(`${step}Name`)}</p>
			<h2>{t(`${step}Title`)}</h2>
			<p>{t(text)}</p>
			<p className={styles["turn"]}>
				<strong>{t("yourTurn")}</strong> {t(`${step}Turn`)}
			</p>
			<div className={styles["paneEnd"]}>
				<Button data-guide-skip="" hierarchy="secondary" onClick={() => void skip()} pending={pending}>
					{t("skip")}
				</Button>
			</div>
			<ErrorLine text={error} />
		</>
	);
}

function DemoEnd({ session, chapters }: Omit<DemoProps, "step">): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const { remove, pending, error } = useEnding(session);
	const hasTree = useStandings()?.of("tree") === "on";
	const did = { ask: t("askTook"), plan: t("planKept"), guard: t("guardWaited") };

	return (
		<>
			<p className={styles["quiet"]}>{t("theEnd")}</p>
			<h2>{t("usedTitle", chapters.length)}</h2>
			<p>{chapters.map((chapter) => did[chapter]).join(" ")}</p>
			{hasTree ? (
				<p className={styles["turn"]}>
					<strong>{t("nextTree")}</strong> {t("nextTreeText")}
				</p>
			) : null}
			<div className={styles["paneEnd"]}>
				{hasTree && side !== undefined ? (
					<Button
						data-guide-tree=""
						hierarchy="primary"
						onClick={() => {
							side.open(TreePane);
						}}
					>
						{t("tryTree")}
					</Button>
				) : null}
				<Button data-guide-delete="" hierarchy="secondary" onClick={() => void remove()} pending={pending}>
					{t("deleteDemo")}
				</Button>
			</div>
			<ErrorLine text={error} />
		</>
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
