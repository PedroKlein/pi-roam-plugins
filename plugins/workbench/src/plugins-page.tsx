// Every plugin of the repo with another version of Pi Roam, on a page of its own.
import { Button } from "@earendil-works/elanor-react";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type ThingViewProps } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { BenchKind } from "../contract.ts";
import { type BENCH_READ, useActs } from "./acts.ts";
import { Details, Doing, Empty, Mark, Quiet, RunButton } from "./parts.tsx";
import { firstLine, needsWhat, roamAnswer } from "./standing.ts";
import { useWords } from "./words.ts";
import styles from "./workbench.module.css";

export function PluginsPage({ workspace, held }: ThingViewProps<typeof BenchKind, typeof BENCH_READ>): ReactNode {
	const t = useWords();
	const acts = useActs(sessionOf(workspace), held, true);
	const { runs, live } = held.data;

	if (runs.roam === undefined) {
		return (
			<div className={styles["pluginsPage"]}>
				<Empty about={t("roamEmpty")} acts={acts} held={held} title={t("roamAsk")} what="roam" />
			</div>
		);
	}

	const { result } = runs.roam;
	const { now, next, plugins } = result;
	const answer = roamAnswer(result, t);
	const needs = plugins.filter(({ state }) => state === "needs");
	const untried = plugins.filter(({ state }) => state === "untried");
	const works = plugins.filter(({ state }) => state === "works");

	return (
		<div className={styles["pluginsPage"]} data-workbench-plugins="">
			<header className={styles["headRow"]}>
				<div className={styles["head"]}>
					<h1>{t("canUpdate", next)}</h1>
					<Quiet>{t("ranWith", next, now)}</Quiet>
				</div>
				<div className={styles["buttons"]}>
					<RunButton acts={acts} live={live} run={{ what: "roam" }}>
						{t("tryNewest")}
					</RunButton>
					<RunButton acts={acts} live={live} run={{ what: "roam", version: next }}>
						{t("runAgain")}
					</RunButton>
				</div>
			</header>
			<Doing acts={acts} live={live} what="roam" />
			<section className={styles["answer"]} data-tone={answer.tone}>
				<Mark tone={answer.tone} />
				<div className={styles["words"]}>
					<b>{answer.title}</b>
					<Quiet>{answer.about}</Quiet>
				</div>
				{needs.length === 0 || acts.run === undefined ? null : (
					<Button
						data-workbench-fix=""
						onClick={() => {
							const list = needs.map(
								({ title, step, text = "" }) => `- ${title}: ${needsWhat(step, t)}. ${firstLine(text)}`,
							);

							acts.say(t("sayRoam", next, list.join("\n")));
						}}
						pending={acts.pending}
					>
						{t("fixAll", needs.length)}
					</Button>
				)}
			</section>
			{needs.length === 0 ? null : (
				<section className={styles["group"]}>
					<h2>{t("needWork")}</h2>
					{needs.map(({ name, title, step, text = "" }) => (
						<div className={styles["plugin"]} data-workbench-needs={name} key={name}>
							<Mark tone={step === "types" ? "warn" : "bad"} />
							<b>{title}</b>
							<div className={styles["words"]}>
								<span>{needsWhat(step, t)}</span>
								<Quiet>{firstLine(text)}</Quiet>
								{text.trim().includes("\n") ? <Details text={text} /> : null}
							</div>
						</div>
					))}
				</section>
			)}
			{untried.length === 0 ? null : (
				<section className={styles["group"]}>
					<h2>{t("couldntTry")}</h2>
					{untried.map(({ name, title, text = "" }) => (
						<div className={styles["plugin"]} key={name}>
							<Mark tone="none" />
							<b>{title}</b>
							<div className={styles["words"]}>
								<Quiet>{firstLine(text)}</Quiet>
							</div>
						</div>
					))}
				</section>
			)}
			{works.length === 0 ? null : (
				<section className={styles["group"]}>
					<h2>
						<Mark tone="good" />
						{t("workAsAre", works.length)}
					</h2>
					<ul className={styles["chips"]}>
						{works.map(({ name, title }) => (
							<li key={name}>{title}</li>
						))}
					</ul>
				</section>
			)}
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</div>
	);
}
