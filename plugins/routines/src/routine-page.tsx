// A routine's page: its runs, when it starts, what it does and may use, what it remembers, and who is here.
import { Button, Heading, InlineCode, Switch, Text } from "@earendil-works/elanor-react";
import { type IdOf, idOf, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	EditIcon,
	ErrorLine,
	type Held,
	Share,
	useAction,
	useHeldEach,
	useLinks,
	useSheet,
	useThing,
	useThings,
	useWorkspace,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { LocationPicker } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import {
	Agent,
	Check,
	CommandLine,
	type Draft,
	type Last,
	type Printed,
	RoamEvent,
	Rules,
	type Run,
	Schedule,
	Steps,
	type Walk,
	Watch,
} from "../contract.ts";
import { blankDraft } from "./blank-draft.ts";
import { CheckLine } from "./check-line.tsx";
import { hasAgent, mostOf } from "./doing.ts";
import { DraftSheet } from "./draft-sheet.tsx";
import { Filled } from "./filled.tsx";
import { levelWords } from "./level-words.ts";
import { MemorySection } from "./memory-section.tsx";
import { pausedWords } from "./paused-form.tsx";
import styles from "./routines.module.css";
import { RunRow } from "./run-row.tsx";
import { RunSheet } from "./run-sheet.tsx";
import { failuresInARow, runsSince } from "./runs.ts";
import { Section } from "./section.tsx";
import { StepsList } from "./steps-list.tsx";
import { TellsLine } from "./tells-field.tsx";
import { TemplateSheet } from "./template-sheet.tsx";
import { useNow } from "./use-now.ts";
import { checkedWords, comes, dollars, useWords } from "./words.ts";

const INFO = ["info"] as const;
const RULES = ["status", "setup", "runs"] as const;
const TASK = ["task"] as const;
const COMMAND = ["command", "printed"] as const;
const STEPS = ["steps", "walks"] as const;
const TIMES = ["times"] as const;
const HAPPENING = ["happening"] as const;
const WATCHED = ["watched"] as const;
const CHECKS = ["checking", "last"] as const;
const FIRST_RUNS = 8;

export type HeldRules = Held<(typeof Rules)["contract"], typeof RULES>;

type Part =
	| typeof Agent
	| typeof Check
	| typeof CommandLine
	| typeof RoamEvent
	| typeof Rules
	| typeof Schedule
	| typeof Steps
	| typeof Watch;

/** The things of `kind` in `workspace`; nothing until known. */
function useAll<K extends Part>(kind: K, workspace: WorkspaceId): readonly IdOf<K>[] | undefined {
	const listed = useThings(workspace, { kind, from: "here" });

	return listed.kind === "ready" ? listed.rows.flatMap((row) => idOf(kind, row) ?? []) : undefined;
}

export function RoutinePage({ workspace }: WorkspaceViewProps): ReactNode {
	const t = useWords();
	const rulesId = useAll(Rules, workspace)?.[0];
	const rules = useThing(Rules, workspace, rulesId, RULES);
	const agents = useAll(Agent, workspace);
	const agent = useThing(Agent, workspace, agents?.[0], TASK);
	const commands = useAll(CommandLine, workspace);
	const command = useThing(CommandLine, workspace, commands?.[0], COMMAND);
	const stepped = useAll(Steps, workspace);
	const steps = useThing(Steps, workspace, stepped?.[0], STEPS);
	const checks = useAll(Check, workspace);
	const check = useThing(Check, workspace, checks?.[0], CHECKS);
	const schedules = useAll(Schedule, workspace);
	const events = useAll(RoamEvent, workspace);
	const watches = useAll(Watch, workspace);
	const at = (things: readonly ThingId[] = []) => things.map((thing) => ({ workspace, thing }));
	const times = useHeldEach(Schedule.contract, at(schedules) as never, TIMES);
	const happenings = useHeldEach(RoamEvent.contract, at(events) as never, HAPPENING);
	const watching = useHeldEach(Watch.contract, at(watches) as never, WATCHED);
	const own = useWorkspace(workspace, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const above = useWorkspace(info?.parent ?? undefined, INFO);

	if (rules.kind !== "ready" || info === undefined || info.parent === null) {
		return <Text>{rules.kind === "loading" ? t("loading") : t("notReady")}</Text>;
	}

	const timed = times.flatMap((hold) => (hold.kind === "ready" ? [hold.held.data.times] : []));
	const happens = happenings.flatMap((hold) => (hold.kind === "ready" ? [hold.held.data.happening] : []));
	const watched = watching.flatMap((hold) => (hold.kind === "ready" ? [hold.held.data.watched] : []));
	const checked = check.kind === "ready" ? check.held.data : undefined;
	const ordered = command.kind === "ready" ? command.held.data : undefined;

	// Saving a draft that lacks a part that is still loading would remove the part.
	const whole =
		schedules?.length === timed.length &&
		events?.length === happens.length &&
		watches?.length === watched.length &&
		(checks?.length === 0 || checked !== undefined) &&
		(commands?.length === 0 || ordered !== undefined) &&
		(stepped?.length === 0 || steps.kind === "ready") &&
		(agents?.length === 0 || agent.kind === "ready");

	const draft: Draft = {
		...blankDraft(info.parent),
		routine: workspace,
		name: info.name,
		starts: [...timed.map(({ when }) => when), ...happens, ...watched],
		...(timed[0] === undefined ? {} : { zone: timed[0].zone }),
		...(checked === undefined ? {} : { check: checked.checking }),
		...(agent.kind === "ready" ? agent.held.data.task : {}),
		...(ordered === undefined ? {} : { command: ordered.command }),
		...(steps.kind === "ready" ? { steps: steps.held.data.steps } : {}),
		...rules.held.data.setup,
	};

	const place = above.kind === "ready" ? above.held.data.info.name : "";

	return (
		<Body
			{...(checked === undefined ? {} : { last: checked.last })}
			{...(ordered === undefined ? {} : { printed: ordered.printed })}
			draft={draft}
			walks={steps.kind === "ready" ? steps.held.data.walks : []}
			held={rules.held}
			rulesId={rulesId}
			key={workspace}
			place={place}
			whole={whole}
			workspace={workspace}
		/>
	);
}

function Body({
	workspace,
	held,
	rulesId,
	draft,
	place,
	last,
	printed,
	walks,
	whole,
}: {
	readonly workspace: WorkspaceId;
	readonly held: HeldRules;
	readonly rulesId: IdOf<typeof Rules> | undefined;
	readonly draft: Draft;
	readonly place: string;
	readonly last?: Last;
	readonly printed?: Printed;
	readonly walks: readonly Walk[];
	/** Every part is known. */
	readonly whole: boolean;
}): ReactNode {
	const t = useWords();
	const sheet = useSheet();
	const { status, setup } = held.data;
	const { edit } = held.can;

	const ours =
		status.does.length === 0 || draft.prompt !== "" || draft.command !== undefined || draft.steps !== undefined;

	const agent = hasAgent(draft);
	const level = mostOf(draft);

	const change =
		edit === undefined || !ours || !whole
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
				<Head
					draft={draft}
					held={held}
					onAsk={() => {
						sheet.open("run");
					}}
					place={place}
				/>
				<Banner held={held} />
				<div className={styles["columns"]}>
					<RunsSection held={held} walks={walks} />
					<div className={styles["column"]}>
						<Section actions={changeButton} title={t("startsWhen")}>
							<ul className={styles["list"]}>
								{first === undefined ? <li>{t("onlyByHand")}</li> : null}
								{status.starts.map(({ thing, label }) => (
									<li key={thing}>
										<b>
											<Filled blanks={setup.blanks} text={label} />
										</b>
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
						<Section
							actions={
								ours && whole ? (
									<Button
										data-routine-as-template=""
										hierarchy="tertiary"
										onClick={() => {
											sheet.open("template");
										}}
									>
										{t("saveTemplate")}
									</Button>
								) : null
							}
							title={t("does")}
						>
							{draft.steps === undefined ? null : (
								<StepsList blanks={setup.blanks} level={setup.level} steps={draft.steps} />
							)}
							<ul className={styles["list"]}>
								{status.does.length === 0 ? <li>{t("nothingYet")}</li> : null}
								{(draft.steps === undefined ? status.does : []).map(({ thing, label }) => (
									<li key={thing}>
										{draft.command === undefined && draft.prompt !== "" ? (
											<Prompt text={draft.prompt} />
										) : (
											<InlineCode>{label}</InlineCode>
										)}
									</li>
								))}
								{(setup.atOnce ?? 1) > 1 ? <li>{t("atOnceLine", setup.atOnce ?? 1)}</li> : null}
								{setup.at === undefined ? null : (
									<li className={styles["folder"]} data-routine-at="">
										<b>{t("worksIn")}</b>
										<p className={styles["quiet"]}>
											<LocationPicker look="row" value={setup.at} workspace={draft.place} />
										</p>
									</li>
								)}
								{setup.apart === true ? (
									<li>
										<b>{t("apart")}</b>
										<p className={styles["quiet"]}>{t("apartNote")}</p>
									</li>
								) : null}
							</ul>
							{draft.model === undefined ? null : (
								<p className={styles["quiet"]}>{`${t("model")}: ${draft.model.model}`}</p>
							)}
							{printed === undefined || printed.text === "" ? null : (
								<>
									<p className={styles["quiet"]}>{t("printed")}</p>
									<pre className={styles["printed"]} data-routine-printed="">
										{printed.text}
									</pre>
								</>
							)}
							{draft.rounds > 1 ? <p className={styles["quiet"]}>{t("roundsLine", draft.rounds)}</p> : null}
							<p className={styles["quiet"]}>
								{t("limitsLine", setup.minutes, agent ? dollars(setup.dollars) : undefined, setup.failures)}
							</p>
						</Section>
						{setup.blanks.length === 0 ? null : (
							<Section title={t("blanks")}>
								<ul className={styles["list"]}>
									{setup.blanks.map(({ key, label, value, ask }) => (
										<li key={key}>
											<b>{label}</b>
											<p className={styles["quiet"]}>
												{[value || t("noValue"), ...(ask ? [t("blankAsk")] : [])].join(". ")}
											</p>
										</li>
									))}
								</ul>
							</Section>
						)}
						<Section title={t("tells")}>
							<ul className={styles["list"]}>
								<li data-routine-tells={setup.tells.to.kind}>
									<TellsLine tells={setup.tells} />
								</li>
								{setup.callable ? (
									<li>
										<b>{t("callable")}</b>
										<p className={styles["quiet"]}>{t("callableNote")}</p>
									</li>
								) : null}
							</ul>
						</Section>
						{agent ? (
							<Section title={t("mayUse")}>
								<ul className={styles["list"]}>
									<li>
										<b>{levelWords(level, t).name}</b>
										<p className={styles["quiet"]}>
											{level === "commands" ? t("banned", setup.bans.length) : levelWords(level, t).note}
										</p>
										{level === "commands" ? <Names names={setup.bans} /> : null}
										{setup.needs === "" ? null : <p className={styles["quiet"]}>{setup.needs}</p>}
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
						) : null}
						{agent ? <MemorySection held={held} rules={rulesId} workspace={workspace} /> : null}
						<Section title={t("people")}>
							<Share workspace={workspace} />
						</Section>
					</div>
				</div>
			</div>
			{sheet.isOpen("run") ? (
				<RunSheet
					held={held}
					onClose={() => {
						sheet.close();
					}}
				/>
			) : null}
			{sheet.isOpen("template") ? (
				<TemplateSheet
					draft={draft}
					onClose={() => {
						sheet.close();
					}}
				/>
			) : null}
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
	onAsk,
}: {
	readonly held: HeldRules;
	readonly draft: Draft;
	readonly place: string;
	/** Has the person say what each run asks for. */
	readonly onAsk: () => void;
}): ReactNode {
	const t = useWords();
	const action = useAction(held);
	const { status } = held.data;
	const { edit, run } = held.can;
	const paused = status.paused !== null;
	const going = held.data.runs.filter(({ endedAt }) => endedAt === 0);
	const busy = going.length >= (held.data.setup.atOnce ?? 1);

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
					onClick={() => {
						if (held.data.setup.blanks.some(({ ask }) => ask)) {
							onAsk();
						} else {
							void action.run(async (context) => run.runNow({}, context));
						}
					}}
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

function RunsSection({ held, walks }: { readonly held: HeldRules; readonly walks: readonly Walk[] }): ReactNode {
	const t = useWords();
	const [all, setAll] = useState(false);
	const links = useLinks();
	const { runs } = held.data;
	const shown = all ? runs : runs.slice(0, FIRST_RUNS);
	const month = new Date();
	const recent = runsSince(runs, new Date(month.getFullYear(), month.getMonth(), 1).getTime());
	const cost = recent.runs.reduce((sum, run) => sum + run.cost, 0);

	return (
		<div className={styles["column"]}>
			<Section
				actions={
					recent.runs.length === 0 ? null : (
						<span className={styles["quiet"]}>
							{t(recent.whole ? "thisMonth" : "lastRuns", recent.runs.length, dollars(cost))}
						</span>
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
							walk={walks.find((walk) => walk.run === run.run)}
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
