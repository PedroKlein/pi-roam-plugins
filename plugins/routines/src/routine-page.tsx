// A routine's page: its runs, when it starts, what it does and may use, what it remembers, and who is here.
import { Button, Heading, InlineCode, Switch, Text } from "@earendil-works/elanor-react";
import { idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	EditIcon,
	ErrorLine,
	type Held,
	Share,
	useAction,
	useLinks,
	useSheet,
	useThing,
	useThings,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { Agent, Check, type Draft, type Last, RoamEvent, Rules, type Run, Schedule } from "../contract.ts";
import { CheckLine } from "./check-line.tsx";
import { levelWords } from "./draft-fields.tsx";
import { blankDraft, DraftSheet } from "./draft-sheet.tsx";
import { MemorySection } from "./memory-section.tsx";
import { pausedWords } from "./paused-form.tsx";
import styles from "./routines.module.css";
import { RunRow } from "./run-row.tsx";
import { failuresInARow } from "./runs.ts";
import { Section } from "./section.tsx";
import { useNow } from "./use-now.ts";
import { checkedWords, comes, dollars, useWords } from "./words.ts";

const INFO = ["info"] as const;
const RULES = ["status", "setup", "notes", "runs"] as const;
const TASK = ["task"] as const;
const TIMES = ["times"] as const;
const HAPPENING = ["happening"] as const;
const CHECKS = ["checking", "last"] as const;
const FIRST_RUNS = 8;

export type HeldRules = Held<(typeof Rules)["contract"], typeof RULES>;

/** The first thing of `kind` in `workspace`, held. */
function useFirst<K extends typeof Agent | typeof Check | typeof RoamEvent | typeof Rules | typeof Schedule>(
	kind: K,
	workspace: WorkspaceId,
) {
	const listed = useThings(workspace, { kind, from: "here" });

	return listed.kind === "ready"
		? listed.rows.map((row) => idOf(kind, row)).find((id) => id !== undefined)
		: undefined;
}

export function RoutinePage({ workspace }: WorkspaceViewProps): ReactNode {
	const t = useWords();
	const rules = useThing(Rules, workspace, useFirst(Rules, workspace), RULES);
	const agent = useThing(Agent, workspace, useFirst(Agent, workspace), TASK);
	const schedule = useThing(Schedule, workspace, useFirst(Schedule, workspace), TIMES);
	const check = useThing(Check, workspace, useFirst(Check, workspace), CHECKS);
	const event = useThing(RoamEvent, workspace, useFirst(RoamEvent, workspace), HAPPENING);
	const own = useWorkspace(workspace, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const above = useWorkspace(info?.parent ?? undefined, INFO);

	if (rules.kind !== "ready" || info === undefined || info.parent === null) {
		return <Text>{rules.kind === "loading" ? t("loading") : t("notReady")}</Text>;
	}

	const times = schedule.kind === "ready" ? schedule.held.data.times : undefined;

	const checked = check.kind === "ready" ? check.held.data : undefined;

	const draft: Draft = {
		...blankDraft(info.parent),
		routine: workspace,
		name: info.name,
		...times,
		...(event.kind === "ready" ? { on: event.held.data.happening } : {}),
		...(checked === undefined ? {} : { check: checked.checking }),
		...(agent.kind === "ready" ? agent.held.data.task : {}),
		...rules.held.data.setup,
	};

	const place = above.kind === "ready" ? above.held.data.info.name : "";

	return (
		<Body
			{...(checked === undefined ? {} : { last: checked.last })}
			draft={draft}
			held={rules.held}
			key={workspace}
			place={place}
			workspace={workspace}
		/>
	);
}

function Body({
	workspace,
	held,
	draft,
	place,
	last,
}: {
	readonly workspace: WorkspaceId;
	readonly held: HeldRules;
	readonly draft: Draft;
	readonly place: string;
	readonly last?: Last;
}): ReactNode {
	const t = useWords();
	const sheet = useSheet();
	const { status, setup } = held.data;
	const { edit } = held.can;
	const ours = status.does.length === 0 || draft.prompt !== "";

	const change =
		edit === undefined || !ours
			? undefined
			: () => {
					sheet.open("edit");
				};

	const [first] = status.starts;
	const now = useNow();

	const changeButton =
		change === undefined ? null : (
			<Button data-routine-change="" hierarchy="tertiary" iconStart={<EditIcon />} onClick={change}>
				{status.does.length === 0 ? t("setUp") : t("edit")}
			</Button>
		);

	return (
		<div className={styles["screen"]} data-routine-page="">
			<div className={styles["page"]}>
				<Head draft={draft} held={held} place={place} />
				<Banner held={held} />
				<div className={styles["columns"]}>
					<RunsSection held={held} />
					<div className={styles["column"]}>
						<Section actions={changeButton} title={t("startsWhen")}>
							<ul className={styles["list"]}>
								{first === undefined ? <li>{t("onlyByHand")}</li> : null}
								{status.starts.map(({ thing, label }) => (
									<li key={thing}>
										<b>{label}</b>
									</li>
								))}
							</ul>
							{status.next > 0 ? (
								<p className={styles["quiet"]}>{t("next", comes(status.next, now, t))}</p>
							) : null}
							{draft.check === undefined ? null : (
								<ul className={styles["list"]}>
									<li>
										<b>{t("checks")}</b>
										<CheckLine check={draft.check} />
										{last === undefined || last.said === "none" ? null : (
											<p className={styles["quiet"]} data-routine-checked={last.said}>
												{checkedWords(last, t)}
											</p>
										)}
									</li>
								</ul>
							)}
						</Section>
						<Section title={t("does")}>
							<ul className={styles["list"]}>
								{status.does.length === 0 ? <li>{t("nothingYet")}</li> : null}
								{status.does.map(({ thing, label }) => (
									<li key={thing}>{draft.prompt === "" ? label : <Prompt text={draft.prompt} />}</li>
								))}
							</ul>
							{draft.rounds > 1 ? <p className={styles["quiet"]}>{t("roundsLine", draft.rounds)}</p> : null}
							<p className={styles["quiet"]}>
								{t("limitsLine", setup.minutes, dollars(setup.dollars), setup.failures)}
							</p>
						</Section>
						<Section title={t("mayUse")}>
							<ul className={styles["list"]}>
								<li>
									<b>{levelWords(setup.level, t).name}</b>
									<p className={styles["quiet"]}>
										{setup.level === "commands"
											? t("banned", setup.bans.length)
											: levelWords(setup.level, t).note}
									</p>
									{setup.level === "commands" ? <Names names={setup.bans} /> : null}
								</li>
								<li>
									{setup.tools.length === 0 ? (
										<span className={styles["quiet"]}>{t("noTools")}</span>
									) : (
										<>
											<b>{t("tools")}</b>
											<Names names={setup.tools} />
										</>
									)}
								</li>
							</ul>
						</Section>
						<MemorySection held={held} />
						<Section title={t("people")}>
							<Share workspace={workspace} />
						</Section>
					</div>
				</div>
			</div>
			{sheet.isOpen("edit") ? (
				<DraftSheet
					first={draft}
					keep={status.does.length > 0}
					onClose={() => {
						sheet.close();
					}}
					onSaved={() => undefined}
				/>
			) : null}
		</div>
	);
}

function Head({
	held,
	draft,
	place,
}: {
	readonly held: HeldRules;
	readonly draft: Draft;
	readonly place: string;
}): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const { status } = held.data;
	const { edit, run } = held.can;
	const paused = status.paused !== null;
	const busy = held.data.runs.some(({ endedAt }) => endedAt === 0);

	return (
		<header className={styles["header"]}>
			<div className={styles["grow"]}>
				<Heading level={1} size={4}>
					{draft.name}
				</Heading>
				<p className={styles["quiet"]}>
					{`${t("routineIn", place)}. ${status.paused?.why === "person" ? t("ranAs", status.as.name) : t("runsAs", status.as.name)}`}
				</p>
				<ErrorLine text={action.error} />
			</div>
			{run === undefined || paused || status.does.length === 0 ? null : (
				<Button
					data-routine-run=""
					disabled={busy}
					hierarchy="secondary"
					onClick={() => void action.run(async (context) => run.runNow({}, context))}
				>
					{t("runNow")}
				</Button>
			)}
			{paused ? (
				<span>{t("paused")}</span>
			) : (
				<span className={styles["switch"]}>
					<span>{status.on ? t("on") : t("off")}</span>
					<Switch.Root
						aria-label={t("on")}
						checked={status.on}
						data-routine-switch=""
						disabled={edit === undefined || status.does.length === 0}
						onCheckedChange={(on) => void action.run(async (context) => edit?.turn({ on }, context))}
					>
						<Switch.Thumb />
					</Switch.Root>
				</span>
			)}
		</header>
	);
}

/** Why it paused itself, with the way on for an Editor. */
function Banner({ held }: { readonly held: HeldRules }): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const { status, runs } = held.data;
	const { edit } = held.can;

	if (status.paused === null) {
		return null;
	}

	const { why } = status.paused;
	const { title, text } = pausedWords(why, status.as.name, failuresInARow(runs), t);

	return (
		<section className={styles["banner"]} data-routine-banner={why}>
			<div className={styles["grow"]}>
				<b>{title}</b>
				<p>{text}</p>
				<ErrorLine text={action.error} />
			</div>
			{edit === undefined ? null : (
				<>
					<Button
						data-routine-again=""
						onClick={() =>
							void action.run(async (context) =>
								why === "person" ? edit.takeOver({}, context) : edit.turn({ on: true }, context),
							)
						}
						pending={action.pending}
					>
						{why === "person" ? t("runAsMe") : t("tryAgain")}
					</Button>
					<Button
						disabled={action.pending}
						hierarchy="tertiary"
						onClick={() => void action.run(async (context) => edit.turn({ on: false }, context))}
					>
						{t("leaveOff")}
					</Button>
				</>
			)}
		</section>
	);
}

function RunsSection({ held }: { readonly held: HeldRules }): ReactNode {
	const t = useWords();
	const [all, setAll] = useState(false);
	const links = useLinks();
	const { runs } = held.data;
	const shown = all ? runs : runs.slice(0, FIRST_RUNS);
	const month = new Date();
	const since = new Date(month.getFullYear(), month.getMonth(), 1).getTime();
	const recent = runs.filter(({ startedAt }) => startedAt >= since);
	const cost = recent.reduce((sum, run) => sum + run.cost, 0);

	return (
		<div className={styles["column"]}>
			<Section
				actions={
					recent.length === 0 ? null : (
						<span className={styles["quiet"]}>{t("thisMonth", recent.length, dollars(cost))}</span>
					)
				}
				title={t("runs")}
			>
				<ul className={styles["list"]}>
					{runs.length === 0 ? <li className={styles["quiet"]}>{t("noRuns")}</li> : null}
					{shown.map((run: Run) => (
						<RunRow
							held={held}
							href={run.session === null ? undefined : links.href({ kind: "workspace", workspace: run.session })}
							key={run.run}
							run={run}
						/>
					))}
				</ul>
				{shown.length < runs.length ? (
					<Button
						hierarchy="tertiary"
						onClick={() => {
							setAll(true);
						}}
					>
						{t("olderRuns")}
					</Button>
				) : null}
			</Section>
		</div>
	);
}

function Prompt({ text }: { readonly text: string }): ReactNode {
	return <p className={styles["prompt"]}>{text}</p>;
}

function Names({ names }: { readonly names: readonly string[] }): ReactNode {
	return names.length === 0 ? null : (
		<p className={styles["codes"]}>
			{names.map((name) => (
				<InlineCode key={name}>{name}</InlineCode>
			))}
		</p>
	);
}
