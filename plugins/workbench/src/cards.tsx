// What the conversation keeps of a run: one card with what came out.
import { Button } from "@earendil-works/elanor-react";
import { agentTool, checkValue, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useLinks, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { BenchKind, PluginsView } from "../contract.ts";
import { messages } from "../messages.ts";
import { BENCH_READ, type HeldBench, useActs } from "./acts.ts";
import { BenchIcon } from "./icons.tsx";
import { Mark, Quiet } from "./parts.tsx";
import { missingText } from "./ship-section.tsx";
import { showSection } from "./shown.ts";
import { firstLine, type Standing, standingOf } from "./standing.ts";
import { Told } from "./told.ts";
import { useWords } from "./words.ts";
import styles from "./workbench.module.css";

export function workbenchCards(self: FacetSelf): void {
	const words = (done: Parameters<typeof messages.message>[0], running: Parameters<typeof messages.message>[0]) => ({
		describe: () => ({ kind: "tool", verb: messages.message(done) }) as const,
		running: () => ({ kind: "tool", verb: messages.message(running) }) as const,
	});

	const card = { standalone: true, item: RunCard } as const;
	const of = (tool: string) => agentTool(BenchKind.name, tool);
	toolCard(self, of("try"), { ...words("callTry", "callingTry"), ...card });
	toolCard(self, of("update"), { ...words("callUpdate", "callingUpdate"), ...card });
	toolCard(self, of("agents"), { ...words("callAgents", "callingAgents"), ...card });
	toolCard(self, of("ship"), { ...words("callShip", "callingShip"), ...card });
	toolCard(self, of("roam"), { ...words("callRoam", "callingRoam"), ...card });
	toolCard(self, of("picture"), words("callPicture", "callingPicture"));
	toolCard(self, of("compared"), words("callCompared", "callingCompared"));
}

function RunCard({ call }: { readonly call: ItemCall }): ReactNode {
	const told = toldBy(call);

	return told === undefined ? null : <OfBench call={call} told={told} />;
}

/** The run that the call made: its kept subject, else its answer while its script still runs. */
function toldBy({ subject, output }: ItemCall): Told | undefined {
	let said: unknown = subject?.["told"];

	if (said === undefined && output !== undefined) {
		try {
			said = (JSON.parse(output) as { told?: unknown }).told;
		} catch {
			return undefined;
		}
	}

	return checkValue(Told, said) === undefined ? (said as Told) : undefined;
}

interface OfBenchProps {
	readonly call: ItemCall;
	readonly told: Told;
}

function OfBench({ call, told }: OfBenchProps): ReactNode {
	const t = useWords();
	const hold = useThing(BenchKind, call.session, told.bench, BENCH_READ);

	if (hold.kind === "loading") {
		return null;
	}

	return hold.kind === "ready" ? (
		<Card held={hold.held} session={call.session} told={told} />
	) : (
		<section className={styles["card"]} data-workbench-card="">
			<div className={styles["cardRow"]}>
				<Quiet>{t("gone")}</Quiet>
			</div>
		</section>
	);
}

interface CardProps {
	readonly told: Told;
	readonly held: HeldBench;
	readonly session: ItemCall["session"];
}

function Card({ told: { bench, what, at, failed }, held, session }: CardProps): ReactNode {
	const t = useWords();
	const acts = useActs(session, held);
	const side = useSessionSide();
	const links = useLinks();
	const { title: name, folder, runs, live } = held.data;
	const isLast = runs[what]?.at === at;
	const why = live.failed?.what === what ? firstLine(live.failed.text) : "";

	const broken: Standing = {
		tone: "bad",
		title: t("failedTitle"),
		about: name,
		lines: why === "" ? [] : [{ tone: "bad", text: why }],
	};

	const found = isLast ? standingOf(what, runs, name, t) : undefined;
	const standing = failed ? broken : found;

	const see = (): void => {
		if (what === "roam") {
			links.open({ kind: "thing", workspace: session, thing: bench }, { kind: "view", view: PluginsView });

			return;
		}

		showSection(bench, what);

		if (side === undefined) {
			links.open({ kind: "thing", workspace: session, thing: bench });
		} else {
			side.open(bench);
		}
	};

	if (standing === undefined) {
		return (
			<section aria-label={t("workbench")} className={styles["card"]} data-workbench-card={what}>
				<div className={styles["cardRow"]}>
					<Quiet>{`${t(what)}. ${t("newerRun")}`}</Quiet>
				</div>
			</section>
		);
	}

	const { ship } = runs;
	const canFinish = what === "ship" && !failed && standing.tone === "warn" && acts.run !== undefined;

	return (
		<section aria-label={t("workbench")} className={styles["card"]} data-workbench-card={what}>
			<div className={styles["cardHead"]}>
				<BenchIcon />
				<div className={styles["words"]}>
					<b>{standing.title}</b>
					<Quiet>{standing.about}</Quiet>
				</div>
			</div>
			{standing.lines.map(({ tone, text }) => (
				<div className={styles["cardRow"]} key={text}>
					<Mark tone={tone} />
					<span>{text}</span>
				</div>
			))}
			<div className={styles["cardFoot"]}>
				{what === "try" && live.open && acts.run !== undefined ? (
					<Button hierarchy="tertiary" onClick={acts.open} pending={acts.pending}>
						{t("openTestPi")}
					</Button>
				) : null}
				<Button data-workbench-see="" hierarchy={canFinish ? "tertiary" : "secondary"} onClick={see}>
					{t(what === "update" && standing.tone !== "good" ? "seeWhy" : SEE[what])}
				</Button>
				{canFinish ? (
					<Button
						hierarchy="secondary"
						onClick={() => {
							acts.say(t("sayMissing", folder, missingText(ship?.result.checks ?? [], t)));
						}}
						pending={acts.pending}
					>
						{t("askFinish")}
					</Button>
				) : null}
			</div>
			{acts.url === undefined ? null : (
				<a className={styles["link"]} href={acts.url} rel="noreferrer" target="_blank">
					{t("openLink")}
				</a>
			)}
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</section>
	);
}

const SEE = {
	try: "seeViews",
	update: "seeAll",
	agents: "seeAll",
	ship: "seeList",
	roam: "seeAllPlugins",
} as const;
