// The plugin in a test Pi: its pictures, and what went wrong there.
import { Button } from "@earendil-works/elanor-react";
import { type ReactNode, useState } from "react";
import { Box, Doing, Empty, Foot, Mark, Picture, Place, Quiet, RunButton, type SectionProps } from "./parts.tsx";
import type { Compared, Look, Problem } from "./results.ts";
import { aboutOf, titleOf } from "./standing.ts";
import { useWords } from "./words.ts";
import styles from "./workbench.module.css";

const LOOKS = { light: "lookLight", dark: "lookDark", phone: "lookPhone", viewer: "lookViewer" } as const;
const ORDER: readonly Look[] = ["light", "dark", "viewer", "phone"];

export function TrySection({ held, acts }: SectionProps): ReactNode {
	const t = useWords();
	const { title: name, folder, runs, live } = held.data;

	if (runs.try === undefined) {
		return <Empty about={t("tryEmpty")} acts={acts} held={held} title={t("testPiWith", name)} what="try" />;
	}

	const { shots, problems, compared } = runs.try.result;
	const seen = problems.filter(({ kind }) => kind === "refused" || kind === "nothing");
	const broken = problems.some(({ kind }) => kind === "page" || kind === "server");
	const sorted = shots.toSorted((a, b) => ORDER.indexOf(a.look) - ORDER.indexOf(b.look));

	return (
		<>
			<div className={styles["body"]}>
				<header className={styles["headRow"]}>
					<div className={styles["head"]}>
						<h2>{t("testPiWith", name)}</h2>
						<Quiet>{t("madeUp")}</Quiet>
					</div>
					{live.open && acts.run !== undefined ? (
						<Button data-workbench-open="" hierarchy="secondary" onClick={acts.open} pending={acts.pending}>
							{t("open")}
						</Button>
					) : null}
				</header>
				{acts.url === undefined ? null : (
					<a className={styles["link"]} href={acts.url} rel="noreferrer" target="_blank">
						{t("openLink")}
					</a>
				)}
				<Doing acts={acts} live={live} what="try" />
				<div className={styles["shots"]}>
					{sorted.map((shot) => {
						const isSeen = shot.look === "viewer" && seen.length > 0;
						const look = t(LOOKS[shot.look]);

						return (
							<figure className={styles["shot"]} data-look={shot.look} key={shot.id}>
								<Picture alt={t("picture", shot.title, look)} held={held} shot={shot} />
								<figcaption>
									<Mark tone={isSeen || broken ? "bad" : "good"} />
									<span>{look}</span>
									{isSeen ? <Quiet>{t("shows", seen[0]?.label ?? "")}</Quiet> : null}
								</figcaption>
							</figure>
						);
					})}
				</div>
				{problems.map((problem) => (
					<OneProblem
						acts={acts}
						folder={folder}
						key={`${problem.kind} ${problem.label ?? ""} ${problem.text}`}
						problem={problem}
					/>
				))}
				{compared === undefined ? null : <WithMockup compared={compared} />}
			</div>
			{acts.run === undefined ? null : (
				<Foot says={problems.length === 0 ? t("applyReady") : t("applyOnce", problems.length)}>
					<RunButton acts={acts} live={live} run={{ what: "try" }}>
						{t("tryAgain")}
					</RunButton>
					<Button
						disabled={problems.length > 0}
						hierarchy={problems.length > 0 ? "secondary" : "primary"}
						onClick={() => {
							acts.say(t("sayApply", folder));
						}}
					>
						{t("apply")}
					</Button>
				</Foot>
			)}
		</>
	);
}

interface OneProblemProps extends Pick<SectionProps, "acts"> {
	readonly folder: string;
	readonly problem: Problem;
}

function OneProblem({ problem, folder, acts }: OneProblemProps): ReactNode {
	const t = useWords();
	const title = titleOf(problem, t);
	const about = aboutOf(problem, t);

	return (
		<Box
			end={
				acts.run === undefined ? null : (
					<Button
						data-workbench-fix=""
						hierarchy="secondary"
						onClick={() => {
							acts.say(t("sayFix", folder, title, about, problem.at ?? ""));
						}}
						pending={acts.pending}
					>
						{t("askToFix")}
					</Button>
				)
			}
			title={title}
			tone="bad"
		>
			<Quiet>{about}</Quiet>
			{problem.at === undefined ? null : <Place at={problem.at} folder={folder} />}
		</Box>
	);
}

function WithMockup({ compared: { mockup, parts, differ, about } }: { readonly compared: Compared }): ReactNode {
	const t = useWords();
	const [isOpen, setOpen] = useState(false);

	return (
		<div className={styles["compared"]}>
			<Quiet>{t("compared", mockup, parts, differ)}</Quiet>
			{about === "" ? null : (
				<button
					aria-expanded={isOpen}
					className={styles["link"]}
					onClick={() => {
						setOpen(!isOpen);
					}}
					type="button"
				>
					{t(isOpen ? "hide" : "seeIt")}
				</button>
			)}
			{isOpen ? <p>{about}</p> : null}
		</div>
	);
}
