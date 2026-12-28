// What a routine looks at outside of Roam, as a person picks it: something on GitHub, or the lines a command prints.
import { Input } from "@earendil-works/elanor-react";
import { PickRow, RowList } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Watched } from "../contract.ts";
import { Labelled } from "./labelled.tsx";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

type OnGitHub = Extract<Watched, { kind: "github" }>;

export function WatchField({
	watched,
	onChange,
}: {
	readonly watched: Watched;
	readonly onChange: (watched: Watched) => void;
}): ReactNode {
	const t = useWords();

	if (watched.kind === "lines") {
		return (
			<>
				<Typed
					hint={t("linesHint")}
					label={t("linesCommand")}
					onChange={(command) => {
						onChange({ ...watched, command });
					}}
					placeholder="ls ~/Scans"
					value={watched.command}
				/>
				<NumberField
					label={t("everyMinutes")}
					max={1440}
					min={1}
					onChange={(minutes) => {
						onChange({ ...watched, minutes });
					}}
					value={watched.minutes}
				/>
			</>
		);
	}

	const { is, repo, label, branch } = watched;

	const change = (next: Partial<Record<"label" | "branch", string>>): void => {
		const all = Object.entries({ label, branch, ...next }).filter(([, value]) => value !== undefined && value !== "");
		onChange({ kind: "github", repo, is, ...Object.fromEntries(all) });
	};

	return (
		<>
			<RowList>
				<PickRow<OnGitHub["is"]>
					label={t("whatIsNew")}
					onPick={(next) => {
						onChange({ kind: "github", repo, is: next });
					}}
					options={[
						{ value: "opened", label: t("pullOpened") },
						{ value: "changed", label: t("pullChanged") },
						{ value: "review", label: t("reviewAsked") },
						{ value: "issue", label: t("issueOpened") },
						{ value: "check", label: t("checkFailed") },
					]}
					value={is}
				/>
			</RowList>
			<Typed
				hint={t("repoHint")}
				label={t("repo")}
				onChange={(next) => {
					onChange({ ...watched, repo: next });
				}}
				placeholder="owner/name"
				value={repo}
			/>
			<div className={styles["pair"]}>
				{is === "check" ? null : (
					<Typed
						label={t("onlyLabel")}
						onChange={(next) => {
							change({ label: next });
						}}
						value={label ?? ""}
					/>
				)}
				{is === "issue" ? null : (
					<Typed
						label={is === "check" ? t("onlyOn") : t("onlyInto")}
						onChange={(next) => {
							change({ branch: next });
						}}
						value={branch ?? ""}
					/>
				)}
			</div>
			<p className={styles["quiet"]}>{t("githubHint")}</p>
		</>
	);
}

function Typed({
	label,
	hint,
	value,
	placeholder,
	onChange,
}: {
	readonly label: string;
	readonly hint?: string;
	readonly value: string;
	readonly placeholder?: string;
	readonly onChange: (value: string) => void;
}): ReactNode {
	return (
		<Labelled label={label} {...(hint === undefined ? {} : { hint })}>
			{(id) => (
				<Input
					id={id}
					onValueChange={onChange}
					value={value}
					{...(placeholder === undefined ? {} : { placeholder })}
				/>
			)}
		</Labelled>
	);
}
