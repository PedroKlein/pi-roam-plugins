// A routine drafted by an agent, to read: when it starts, what it does, and what it asks for, set apart.
import { InlineCode } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import type { Draft } from "../contract.ts";
import { CheckLine } from "./check-line.tsx";
import { levelWords } from "./draft-fields.tsx";
import { HappeningLine } from "./happening-field.tsx";
import styles from "./routines.module.css";
import { NextTimes } from "./starts-field.tsx";
import { whenWords } from "./when-words.ts";
import { dollars, useWords } from "./words.ts";

export function DraftView({ draft, runsAs }: { readonly draft: Draft; readonly runsAs?: string }): ReactNode {
	const t = useWords();
	const { when, zone, prompt, rounds, level, bans, tools, memory, needs, minutes, failures, check, on } = draft;

	return (
		<dl className={styles["draft"]}>
			<dt>{t("starts")}</dt>
			<dd>
				{on === undefined ? null : <HappeningLine on={on} />}
				{when === undefined ? null : whenWords(when)}
				{on === undefined && when === undefined ? t("onlyByHand") : null}
				<NextTimes {...(when === undefined ? {} : { when })} zone={zone} />
			</dd>
			{check === undefined ? null : (
				<>
					<dt>{t("checks")}</dt>
					<dd>
						<CheckLine check={check} />
					</dd>
				</>
			)}
			<dt>{t("does")}</dt>
			<dd>
				<p className={styles["prompt"]}>{prompt}</p>
				{rounds > 1 ? <p className={styles["quiet"]}>{t("roundsLine", rounds)}</p> : null}
			</dd>
			<div className={styles["asks"]} data-routine-asks={level}>
				<b>{t("asksFor")}</b>
				<p>{levelWords(level, t).name}</p>
				{needs === "" ? null : <p className={styles["quiet"]}>{needs}</p>}
				{level === "commands" && bans.length > 0 ? <Codes label={t("bannedHere")} names={bans} /> : null}
				{tools.length > 0 ? <Codes label={t("tools")} names={tools} /> : null}
				{memory ? <p>{t("withMemory")}</p> : null}
			</div>
			<dt>{t("limits")}</dt>
			<dd>{t("limitsLine", minutes, dollars(draft.dollars), failures)}</dd>
			{runsAs === undefined ? null : (
				<>
					<dt>{t("runsAsLabel")}</dt>
					<dd>{runsAs}</dd>
				</>
			)}
		</dl>
	);
}

function Codes({ label, names }: { readonly label: string; readonly names: readonly string[] }): ReactNode {
	return (
		<p className={styles["codes"]}>
			<span>{`${label}:`}</span>
			{names.map((name) => (
				<InlineCode key={name}>{name}</InlineCode>
			))}
		</p>
	);
}
