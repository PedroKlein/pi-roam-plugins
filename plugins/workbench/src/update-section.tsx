// Whether what people saved opens in the new version.
import { Button } from "@earendil-works/elanor-react";
import { ChevronRightIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Box, Details, Doing, Empty, Foot, Quiet, Row, RunButton, type SectionProps } from "./parts.tsx";
import type { Kept, UpdateResult } from "./results.ts";
import { firstLine, isBroken } from "./standing.ts";
import { useWords, type Words } from "./words.ts";
import styles from "./workbench.module.css";

export function UpdateSection({ held, acts }: SectionProps): ReactNode {
	const t = useWords();
	const { title: name, folder, runs, live } = held.data;

	if (runs.update === undefined) {
		return <Empty about={t("updateEmpty")} acts={acts} held={held} title={t("survive")} what="update" />;
	}

	const { result } = runs.update;
	const { from, to, kept, freshErrors, ms } = result;
	const saved = sum(kept, "saved");
	const opened = sum(kept, "opened");

	return (
		<>
			<div className={styles["body"]}>
				<h2>{t("survive")}</h2>
				<Doing acts={acts} live={live} what="update" />
				<div className={styles["versions"]}>
					<div>
						<Quiet>{from.source === "installed" ? t("inYourPi") : t("before", from.name)}</Quiet>
						<b>{from.version}</b>
						<Quiet>{saved === 0 ? t("nothingSaved") : t("savedSome", saved)}</Quiet>
					</div>
					<ChevronRightIcon />
					<div>
						<Quiet>{t("yourChanges")}</Quiet>
						<b>{to.version}</b>
						<Quiet>{openedWords(saved, opened, t)}</Quiet>
					</div>
				</div>
				<Broken acts={acts} folder={folder} name={name} result={result} />
				<ul className={styles["rows"]}>
					{kept.map((each) => (
						<Row
							about={keptWords(each, t)}
							key={each.name}
							title={t("keptBy", upper(each.name), from.version)}
							tone={keptTone(each)}
						/>
					))}
					<Row
						about={freshErrors.length === 0 ? t("freshWorks") : firstLine(freshErrors[0] ?? "")}
						title={t("fresh", name)}
						tone={freshErrors.length === 0 ? "good" : "bad"}
					/>
				</ul>
			</div>
			<Foot says={t("took", Math.max(1, Math.round(ms / 1000)))}>
				<RunButton acts={acts} live={live} run={{ what: "update" }}>
					{t("testAgain")}
				</RunButton>
			</Foot>
		</>
	);
}

interface BrokenProps extends Pick<SectionProps, "acts"> {
	readonly name: string;
	readonly folder: string;
	readonly result: UpdateResult;
}

function Broken({ acts, name, folder, result }: BrokenProps): ReactNode {
	const t = useWords();
	const { sameVersion, diff, errors, untried } = result;

	const ask = (text: string, label: string) =>
		acts.run === undefined ? null : (
			<div className={styles["boxEnd"]}>
				<Button
					data-workbench-fix=""
					onClick={() => {
						acts.say(text);
					}}
					pending={acts.pending}
				>
					{label}
				</Button>
			</div>
		);

	if (untried !== undefined) {
		return (
			<Box title={t("untriedTitle")} tone="none">
				<Quiet>{firstLine(untried)}</Quiet>
				<Details text={untried} />
			</Box>
		);
	}

	if (sameVersion.length > 0) {
		const names = sameVersion.map((each) => each.name).join(", ");

		return (
			<Box title={t("shapeTitle")} tone="bad">
				<p>{t("shapeAbout", name)}</p>
				<pre className={styles["code"]}>
					{sameVersion.map((each) => `${t("sameIn", each.name, each.version)}\n`)}
					{diff.map((line) => (
						<span data-added={line.startsWith("+")} key={line}>
							{`${line}\n`}
						</span>
					))}
				</pre>
				{ask(t("sayVersion", folder, names), t("askVersion"))}
			</Box>
		);
	}

	return isBroken(result) ? (
		<Box title={t("brokenTitle")} tone="bad">
			<Quiet>{firstLine(errors[0] ?? "")}</Quiet>
			{errors.length === 0 ? null : <Details text={errors.join("\n\n")} />}
			{ask(t("sayFix", folder, t("brokenTitle"), errors.join("\n"), ""), t("askToFix"))}
		</Box>
	) : null;
}

const sum = (kept: readonly Kept[], what: "saved" | "opened"): number =>
	kept.reduce((all, each) => all + each[what], 0);

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function openedWords(saved: number, opened: number, t: Words): string {
	if (saved === 0) {
		return "";
	}

	if (opened === 0) {
		return t("openedNone");
	}

	return opened < saved ? t("openedSome", opened) : t("openedAll");
}

function keptTone({ saved, opened, same = saved }: Kept): "good" | "warn" | "bad" {
	if (opened < saved) {
		return "bad";
	}

	return same < saved ? "warn" : "good";
}

function keptWords({ saved, opened, same }: Kept, t: Words): string {
	if (same === undefined || opened < saved) {
		return t("keptCount", saved, opened);
	}

	return same < saved ? t("keptOther", saved, opened, saved - same) : t("keptSame", saved, opened);
}
