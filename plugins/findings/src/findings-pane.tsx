// The findings beside the chat, live: what to fix and what to leave, what each fix took, and what a second look added.
import { Button } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CheckIcon,
	ErrorLine,
	type Held,
	type ThingViewProps,
	useLinks,
	useNarrowViewport,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { FileLinks } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useState } from "react";
import { type Finding, type Memory, RepoView, type Review, type ReviewId, type ReviewKind } from "../contract.ts";
import { type Acts, type HeldReview, REVIEW_READ, useActs } from "./acts.ts";
import styles from "./findings.module.css";
import { OneFinding } from "./one-finding.tsx";
import { Lines, Pick, Quiet, Section } from "./parts.tsx";
import {
	choiceOf,
	fixedIn,
	fixOf,
	isFarOff,
	isTimeToStop,
	open,
	realLines,
	saidLines,
	sum,
	toFix,
	undecided,
	underWay,
} from "./review.ts";
import { useWords } from "./words.ts";

export function FindingsPane({
	workspace,
	thing,
	held,
}: ThingViewProps<typeof ReviewKind, typeof PANE_READ>): ReactNode {
	const place = useWorkspace(workspace, ["info"]);

	return place.kind === "ready" && place.held.data.info.kind === SessionWorkspace.name ? (
		<InSession held={held} review={thing} session={sessionOf(workspace)} workspace={workspace} />
	) : null;
}

export const PANE_READ = ["name", ...REVIEW_READ] as const;

export interface PaneProps {
	readonly held: HeldReview;
	readonly acts: Acts;
}

interface InSessionProps {
	readonly held: Held<(typeof ReviewKind)["contract"], typeof PANE_READ>;
	readonly review: ReviewId;
	readonly session: SessionId;
	readonly workspace: WorkspaceId;
}

function InSession({ held, review: id, session, workspace }: InSessionProps): ReactNode {
	const acts = useActs(session);
	const [shown, setShown] = useState<string>();
	const { review } = held.data;
	const one = review.findings.find((finding) => finding.id === shown);

	return (
		<div className={styles["pane"]} data-findings={id}>
			{one === undefined ? (
				<List acts={acts} held={held} name={held.data.name} openOne={setShown} repo={{ workspace, review: id }} />
			) : (
				<FileLinks session={session}>
					<OneFinding acts={acts} finding={one} held={held} key={one.id} openOne={setShown} />
				</FileLinks>
			)}
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</div>
	);
}

interface ListProps extends PaneProps {
	readonly name: string;
	readonly openOne: (id: string) => void;
	readonly repo: { readonly workspace: WorkspaceId; readonly review: ReviewId };
}

function List({ name, held, acts, openOne, repo }: ListProps): ReactNode {
	const t = useWords();
	const { review, memory } = held.data;
	const waiting = open(review);
	const left = review.findings.filter(({ settled }) => settled === "left");
	const isLaterLook = review.round > 1;
	const isPhone = useNarrowViewport();
	const minor = waiting.filter((finding) => isMinor(finding, memory));

	const row = (finding: Finding) => (
		<OpenRow acts={acts} finding={finding} held={held} key={finding.id} openOne={openOne} />
	);

	return (
		<>
			<div className={styles["body"]}>
				<Head name={name} review={review} />
				{review.told && review.findings.length === 0 ? (
					<p className={styles["words"]}>{t(review.mode === "cut" ? "nothingToCut" : "nothing")}</p>
				) : null}
				{!review.done && isTimeToStop(review, memory.rules) ? <StopHere review={review} /> : null}
				<Fixes acts={acts} openOne={openOne} review={review} says={held.can.decide !== undefined} />
				{isLaterLook ? (
					<Group title={t("new")}>{waiting.map(row)}</Group>
				) : (
					<>
						<Group title={t(review.mode === "cut" ? "canBeRemoved" : "somebodyHits")}>
							{waiting.filter((finding) => !isMinor(finding, memory)).map(row)}
						</Group>
						{isPhone && review.mode === "fix" && minor.length > 0 ? (
							<details className={styles["section"]} data-findings-minor="">
								<summary>
									<span>{t("notWorthCount", minor.length)}</span>
									<Lines lines={sum(minor.map(({ fixes }) => fixes[0]?.lines ?? 0))} />
								</summary>
								<ul className={styles["rows"]}>{minor.map(row)}</ul>
								<ToRepo {...repo} />
							</details>
						) : (
							<Group end={<ToRepo {...repo} />} title={t(review.mode === "cut" ? "wouldKeep" : "notWorth")}>
								{minor.map(row)}
							</Group>
						)}
					</>
				)}
				{left.length === 0 ? null : (
					<details className={styles["section"]}>
						<summary>{`${t("left")} (${String(left.length)})`}</summary>
						<ul className={styles["rows"]}>
							{left.map((finding) => (
								<LeftRow finding={finding} key={finding.id} openOne={openOne} />
							))}
						</ul>
						<ToRepo {...repo} />
					</details>
				)}
			</div>
			<Foot acts={acts} held={held} />
		</>
	);
}

function Group({
	title,
	end,
	children,
}: {
	readonly title: string;
	readonly end?: ReactNode;
	readonly children: readonly ReactNode[];
}): ReactNode {
	return children.length === 0 ? null : (
		<Section end={end} title={title}>
			<ul className={styles["rows"]}>{children}</ul>
		</Section>
	);
}

function Head({ name, review }: { readonly name: string; readonly review: Review }): ReactNode {
	const t = useWords();
	const { about, round, findings, mode, told } = review;
	const added = findings.filter((finding) => finding.round === round).length;
	const count = findings.length;

	const first =
		mode === "cut" ? t("canGo", findings.filter(({ leave }) => leave === undefined).length) : t("found", count);

	if (round > 1) {
		return (
			<header className={styles["head"]}>
				<h2>{t("secondLook")}</h2>
				<Quiet>{t("fixedNew", fixedIn(review).length, added)}</Quiet>
			</header>
		);
	}

	return (
		<header className={styles["head"]}>
			<h2>{told ? first : t("looking")}</h2>
			<Quiet>{about === "" ? name : `${name}, ${about}`}</Quiet>
		</header>
	);
}

function StopHere({ review }: { readonly review: Review }): ReactNode {
	const t = useWords();
	const added = review.findings.filter(({ round }) => round === review.round);
	const caused = added.filter(({ from }) => from !== undefined).length;

	return (
		<div className={styles["stop"]} data-findings-stop="">
			<b>{t("stopHere")}</b>
			<span>{added.length === 0 ? t("stopNothing") : t("stopWhy", added.length, caused)}</span>
		</div>
	);
}

function ToRepo({ workspace, review }: ListProps["repo"]): ReactNode {
	const t = useWords();
	const links = useLinks();
	const target = { kind: "thing", workspace, thing: review } as const;
	const face = { kind: "view", view: RepoView } as const;

	return (
		<a className={styles["link"]} data-findings-repo-link="" href={links.href(target, face)}>
			{t("remembered")}
		</a>
	);
}

interface OpenRowProps extends PaneProps {
	readonly finding: Finding;
	readonly openOne: (id: string) => void;
}

function OpenRow({ held, acts, finding, openOne }: OpenRowProps): ReactNode {
	const t = useWords();
	const { review, memory } = held.data;
	const { id, title, who, breaks, leave, risk, from } = finding;
	const choice = choiceOf(finding, memory.rules);
	const fix = finding.fixes[choice?.fix ?? 0];
	const minor = isMinor(finding, memory) || review.round > 1;
	const cause = review.findings.find((each) => each.id === from);
	const decide = held.can.decide;
	const why = leave ?? breaks;

	const choose =
		decide === undefined
			? undefined
			: (fixes: boolean) => {
					acts.choose(decide, id, fixes ? { fix: 0 } : {});
				};

	return (
		<li
			className={styles["row"]}
			data-findings-row={id}
			data-inline={minor || review.mode === "cut"}
			data-minor={minor}
		>
			<div className={styles["rowWords"]}>
				<button
					className={styles["title"]}
					onClick={() => {
						openOne(id);
					}}
					type="button"
				>
					{title}
				</button>
				{risk === undefined ? null : (
					<span className={styles["risk"]}>
						{t(({ security: "riskSecurity", data: "riskData", undo: "riskUndo" } as const)[risk])}
					</span>
				)}
				{minor ? (
					<Quiet>{cause === undefined ? why : t("fromFix", cause.title)}</Quiet>
				) : (
					<>
						{who === undefined ? null : <span>{who}</span>}
						<Quiet>{breaks}</Quiet>
						{leave === undefined ? null : <Quiet>{t("wouldLeave", leave)}</Quiet>}
						{finding.proof === undefined && review.mode !== "cut" ? <Quiet>{t("guess")}</Quiet> : null}
					</>
				)}
			</div>
			<div className={styles["rowEnd"]}>
				<Pick
					choose={choose}
					finding={finding}
					fixes={choice === undefined ? undefined : choice.fix !== undefined}
					mode={review.mode}
				/>
				{fix === undefined ? null : <Lines lines={fix.lines} strong={review.mode === "cut"} />}
			</div>
		</li>
	);
}

function LeftRow({ finding, openOne }: RowProps): ReactNode {
	const { id, title, choice, leave, breaks } = finding;

	return (
		<li className={styles["row"]} data-findings-row={id} data-minor="true">
			<div className={styles["rowWords"]}>
				<button
					className={styles["title"]}
					onClick={() => {
						openOne(id);
					}}
					type="button"
				>
					{title}
				</button>
				<Quiet>{choice?.why ?? leave ?? breaks}</Quiet>
			</div>
		</li>
	);
}

interface RowProps {
	readonly finding: Finding;
	readonly openOne: (id: string) => void;
}

interface FixesProps {
	readonly review: Review;
	readonly acts: Acts;
	readonly openOne: (id: string) => void;
	/** Whether the reader may ask the agent for more. */
	readonly says: boolean;
}

function Fixes({ review, acts, openOne, says }: FixesProps): ReactNode {
	const t = useWords();
	const done = fixedIn(review);
	const busy = underWay(review);

	if (done.length + busy.length === 0) {
		return null;
	}

	const total =
		done.length === 0 ? null : (
			<span className={styles["lines"]} data-strong="true">
				{t("linesSaid", realLines(done), saidLines(done))}
			</span>
		);

	return (
		<Section end={total} title={t(busy.length > 0 ? "fixing" : "fixed")}>
			<ul className={styles["rows"]}>
				{[...done, ...busy].map((finding) => {
					const { id, title, outcome } = finding;
					const said = saidLines([finding]);

					return (
						<li className={styles["row"]} data-findings-fixed={outcome !== undefined} key={id}>
							<span aria-hidden="true" className={styles["mark"]} data-done={outcome !== undefined}>
								{outcome === undefined ? null : <CheckIcon />}
							</span>
							<div className={styles["rowWords"]}>
								<button
									className={styles["title"]}
									onClick={() => {
										openOne(id);
									}}
									type="button"
								>
									{title}
								</button>
								<Quiet>{t("saidLines", said)}</Quiet>
							</div>
							{says && !review.done && outcome !== undefined && isFarOff(finding) ? (
								<Button
									data-findings-smaller={id}
									density="compact"
									disabled={acts.pending}
									hierarchy="tertiary"
									onClick={() => {
										acts.say(t("smallerMessage", title, outcome.lines, said));
									}}
								>
									{t("smaller")}
								</Button>
							) : null}
							{outcome === undefined ? null : <Lines lines={outcome.lines} strong={isFarOff(finding)} />}
						</li>
					);
				})}
			</ul>
		</Section>
	);
}

function Foot({ held, acts }: PaneProps): ReactNode {
	const t = useWords();
	const { review, memory } = held.data;
	const { rules } = memory;
	const decide = held.can.decide;

	if (decide === undefined || !review.told || review.done || review.findings.length === 0) {
		return null;
	}

	const waiting = open(review);
	const unsaid = undecided(review, rules);
	const fixes = toFix(review, rules);
	const isCut = review.mode === "cut";
	const busy = underWay(review);

	const finish = () => {
		acts.run(async (context) => decide.finish({}, context));
	};

	const lookAgain = (hierarchy: "primary" | "tertiary") => (
		<Button
			data-findings-again=""
			disabled={acts.pending}
			hierarchy={hierarchy}
			onClick={() => {
				acts.say(t("lookAgainMessage"));
			}}
		>
			{t("lookAgain")}
		</Button>
	);

	if (waiting.length === 0) {
		return busy.length > 0 ? (
			<footer className={styles["foot"]}>
				<b>{t("fixesUnderWay", busy.length)}</b>
			</footer>
		) : (
			<footer className={styles["foot"]}>
				<span className={styles["grow"]} />
				<Button data-findings-finish="" disabled={acts.pending} hierarchy="tertiary" onClick={finish}>
					{t("finish")}
				</Button>
				{review.round > 1 ? null : lookAgain("primary")}
			</footer>
		);
	}

	if (fixes.length === 0 && unsaid.length === 0) {
		return (
			<footer className={styles["foot"]}>
				{fixedIn(review).length === 0 ? null : lookAgain("tertiary")}
				<span className={styles["grow"]} />
				<Button data-findings-finish="" onClick={finish} pending={acts.pending}>
					{t("leaveAll")}
				</Button>
			</footer>
		);
	}

	const total = sum(fixes.map((finding) => fixOf(finding, rules)?.lines ?? 0));
	const all = sum(waiting.map((finding) => finding.fixes[choiceOf(finding, rules)?.fix ?? 0]?.lines ?? 0));

	return (
		<footer className={styles["foot"]}>
			<div className={styles["footWords"]}>
				<b>{t(total < 0 ? "aboutLess" : "about", total)}</b>
				{isCut ? <Quiet>{t("testsStay")}</Quiet> : null}
				{fixes.length === waiting.length || isCut ? null : <Quiet>{t("fixingAll", waiting.length, all)}</Quiet>}
			</div>
			<Button
				data-findings-go=""
				disabled={unsaid.length > 0}
				onClick={() => {
					acts.settle(decide, review.mode);
				}}
				pending={acts.pending}
			>
				{unsaid.length > 0 ? t("chooseFirst", unsaid.length) : t(isCut ? "removeCount" : "fixCount", fixes.length)}
			</Button>
		</footer>
	);
}

/** Whether the agent would leave it, so it stands below, in short. A choice doesn't move it. */
function isMinor({ leave, risk }: Finding, { rules }: Memory): boolean {
	return leave !== undefined && (risk === undefined || !rules.ask);
}
