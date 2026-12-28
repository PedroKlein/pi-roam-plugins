// A routine drafted by an agent, to read: when it starts, what it does, and what it asks for, set apart.
import { InlineCode } from "@earendil-works/elanor-react";
import { LocationPicker } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Blank, Draft } from "../contract.ts";
import { CheckLine } from "./check-line.tsx";
import { levelWords } from "./draft-fields.tsx";
import { HappeningLine } from "./happening-field.tsx";
import styles from "./routines.module.css";
import { isHappening, isWatched } from "./start-kinds.ts";
import { NextTimes, timeIn } from "./starts-field.tsx";
import { TellsLine } from "./tells-field.tsx";
import { watchWords } from "./watch-words.ts";
import { whenWords } from "./when-words.ts";
import { dollars, useWords } from "./words.ts";

export function DraftView({ draft, runsAs }: { readonly draft: Draft; readonly runsAs?: string }): ReactNode {
	const t = useWords();
	const { starts, zone, prompt, command, rounds, level, bans, tools, memory, needs, minutes, failures, check } = draft;
	const { blanks, tells, callable, model, at, room } = draft;

	return (
		<dl className={styles["draft"]}>
			<dt>{t("starts")}</dt>
			<dd>
				{starts.length === 0 ? t("onlyByHand") : null}
				{starts.map((start) => {
					const when = timeIn(start);

					return (
						<div key={JSON.stringify(start)}>
							{isHappening(start) ? <HappeningLine on={start} /> : null}
							{isWatched(start) ? watchWords(start) : null}
							{when === undefined ? null : (
								<>
									{whenWords(when)}
									<NextTimes when={when} zone={zone} />
								</>
							)}
						</div>
					);
				})}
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
				{command === undefined ? (
					<p className={styles["prompt"]}>
						<Filled blanks={blanks} text={prompt} />
					</p>
				) : (
					<InlineCode data-routine-command="">{command}</InlineCode>
				)}
				{model === undefined ? null : <p className={styles["quiet"]}>{`${t("model")}: ${model.model}`}</p>}
				{rounds > 1 ? <p className={styles["quiet"]}>{t("roundsLine", rounds)}</p> : null}
			</dd>
			{at === undefined ? null : (
				<>
					<dt>{t("worksIn")}</dt>
					<dd>
						<LocationPicker look="row" value={at} workspace={draft.place} />
					</dd>
				</>
			)}
			<dt>{t("tells")}</dt>
			<dd>
				<TellsLine tells={tells} />
			</dd>
			<div className={styles["asks"]} data-routine-asks={level}>
				<b>{t("asksFor")}</b>
				<p>{command === undefined ? levelWords(level, t).name : t("commandAsks")}</p>
				{needs === "" ? null : <p className={styles["quiet"]}>{needs}</p>}
				{command === undefined && level === "commands" && bans.length > 0 ? (
					<Codes label={t("bannedHere")} names={bans} />
				) : null}
				{command === undefined && tools.length > 0 ? <Codes label={t("tools")} names={tools} /> : null}
				{level !== "read" && command === undefined && starts.some(isWatched) ? <p>{t("othersWrite")}</p> : null}
				{memory ? <p>{t("withMemory")}</p> : null}
				{callable ? <p>{t("callableLine")}</p> : null}
				{(draft.atOnce ?? 1) > 1 ? <p>{t("atOnceLine", draft.atOnce ?? 1)}</p> : null}
				{draft.apart === true && room === undefined ? <p>{t("apartNote")}</p> : null}
				{room === undefined ? null : <p>{`${t("room")}. ${t("roomNote")}`}</p>}
			</div>
			<dt>{t("limits")}</dt>
			<dd>{t("limitsLine", minutes, command === undefined ? dollars(draft.dollars) : undefined, failures)}</dd>
			{runsAs === undefined ? null : (
				<>
					<dt>{t("runsAsLabel")}</dt>
					<dd>{runsAs}</dd>
				</>
			)}
		</dl>
	);
}

/** A prompt with its blanks set apart: each its value, or what it asks for. */
function Filled({ text, blanks }: { readonly text: string; readonly blanks: readonly Blank[] }): ReactNode {
	return text.split(/(\{\{\s*[a-z][a-z0-9_]*\s*\}\})/).map((part, at) => {
		const blank = at % 2 === 1 ? blanks.find(({ key }) => key === part.slice(2, -2).trim()) : undefined;

		return blank === undefined ? (
			part
		) : (
			<mark className={styles["blank"]} key={`${String(at)} ${blank.key}`}>
				{blank.value || blank.label}
			</mark>
		);
	});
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
