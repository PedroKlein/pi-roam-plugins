// What is still missing before the plugin goes out.
import { Button } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import { Details, Doing, Empty, Foot, Picture, Quiet, Row, RunButton, type SectionProps } from "./parts.tsx";
import type { Check, Shot } from "./results.ts";
import { checkAbout, checkTitle, firstLine, isMissing } from "./standing.ts";
import { useWords, type Words } from "./words.ts";
import styles from "./workbench.module.css";

const REPAIRS: Readonly<Partial<Record<Check["name"], "takeAgain" | "add">>> = {
	pictures: "takeAgain",
	mention: "add",
};

const TONES = { done: "good", missing: "warn", untried: "none" } as const;

export function ShipSection({ held, acts, allPlugins }: SectionProps & { readonly allPlugins: ReactNode }): ReactNode {
	const t = useWords();
	const { folder, runs, live } = held.data;

	if (runs.ship === undefined) {
		return <Empty about={t("shipEmpty")} acts={acts} held={held} title={t("whatPeopleSee")} what="ship" />;
	}

	const { from, to, before, beforeFailed, after, checks } = runs.ship.result;

	const shot = (picture: Shot | undefined, label: string) =>
		picture === undefined ? null : (
			<figure className={styles["shot"]}>
				<Picture alt={label} held={held} shot={picture} />
				<figcaption>
					<Quiet>{label}</Quiet>
				</figcaption>
			</figure>
		);

	return (
		<>
			<div className={styles["body"]}>
				<h2>{t("whatPeopleSee")}</h2>
				<Doing acts={acts} live={live} what="ship" />
				<div className={styles["shots"]}>
					{shot(before, t("beforePicture", from))}
					{shot(after, to)}
				</div>
				{beforeFailed === undefined ? null : <Quiet>{t("beforeFailed", from, firstLine(beforeFailed))}</Quiet>}
				<ul className={styles["rows"]}>
					{checks.map((check) => (
						<Row
							about={checkAbout(check, t)}
							end={
								acts.run !== undefined && isMissing(check) ? (
									<Repair acts={acts} check={check} folder={folder} />
								) : null
							}
							key={`${check.name} ${check.name === "mention" ? (check.about[0] ?? "") : ""}`}
							title={checkTitle(check, t)}
							tone={TONES[check.state]}
						/>
					))}
				</ul>
				{checks
					.filter((check) => isMissing(check) && check.about.join("\n").includes("\n"))
					.map(({ name, about }) => (
						<Details key={name} text={about.join("\n\n")} />
					))}
				{allPlugins}
			</div>
			<Foot says={t("nothingLeaves")}>
				<RunButton acts={acts} live={live} run={{ what: "ship" }}>
					{t("testAgain")}
				</RunButton>
				{acts.run === undefined ? null : (
					<>
						<Button
							hierarchy="secondary"
							onClick={() => {
								acts.say(t("sayPullRequest", folder));
							}}
							pending={acts.pending}
						>
							{t("openPullRequest")}
						</Button>
						<Button
							hierarchy="primary"
							onClick={() => {
								acts.say(t("sayApply", folder));
							}}
							pending={acts.pending}
						>
							{t("applyToPi")}
						</Button>
					</>
				)}
			</Foot>
		</>
	);
}

interface RepairProps extends Pick<SectionProps, "acts"> {
	readonly check: Check;
	readonly folder: string;
}

function Repair({ acts, check, folder }: RepairProps): ReactNode {
	const t = useWords();
	const { name } = check;

	return (
		<Button
			data-workbench-repair={name}
			hierarchy="secondary"
			onClick={() => {
				acts.say(repairText(check, folder, t));
			}}
			pending={acts.pending}
		>
			{t(REPAIRS[name] ?? "fixIt")}
		</Button>
	);
}

function repairText(check: Check, folder: string, t: Words): string {
	const { name, about } = check;

	switch (name) {
		case "pictures":
			return t("sayPictures", folder, about.join(", "));
		case "mention":
			return t("sayMention", folder, about[0] ?? "");
		case "update":
		case "tests":
		case "version":
		case "types":
		case "check":
		case "phone":
			return t("sayFix", folder, checkTitle(check, t), about.map(firstLine).join(", "), "");
	}
}

export const missingText = (checks: readonly Check[], t: Words): string =>
	checks
		.filter(isMissing)
		.map((check) => `- ${checkTitle(check, t)}. ${checkAbout(check, t)}`)
		.join("\n");
