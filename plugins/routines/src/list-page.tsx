// Every routine in the places a person can open, by place, with the box that has one drafted.
import { Button, Heading, Switch, Tabs, Text } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, type SelectionRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ErrorLine,
	type PagedHold,
	useAction,
	useLinks,
	useMe,
	useSelection,
	useSheet,
	useTargetNames,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { AllRoutines, type Draft, type RoutineSummary, Rules, type RulesId, type Template } from "../contract.ts";
import { AskBox } from "./ask-box.tsx";
import { blankDraft } from "./blank-draft.ts";
import { DraftSheet } from "./draft-sheet.tsx";
import { usePlaces } from "./places-here.ts";
import styles from "./routines.module.css";
import { StateIcon } from "./state-icon.tsx";
import { ImportSheet, TemplateList } from "./template-list.tsx";
import { draftFrom } from "./templates.ts";
import { useNow } from "./use-now.ts";
import { comes, runWords, useWords } from "./words.ts";

const NO_READ = [] as const;

interface Listed {
	readonly row: SelectionRow<WorkspaceId>;
	readonly summary: RoutineSummary;
}

const TABS = ["all", "needsYou", "running", "mine", "off"] as const;

type Tab = (typeof TABS)[number] | "templates";

const isRunning = ({ state }: RoutineSummary): boolean => state === "running" || state === "waiting";

const needsYou = ({ state }: RoutineSummary): boolean => state === "asks" || state === "paused";

interface Routines {
	readonly hold: PagedHold<SelectionRow<WorkspaceId>>;
	readonly listed: readonly Listed[];
	/** How many wait for a person. */
	readonly waiting: number;
}

/** Every routine the person may see. */
function useRoutines(): Routines {
	const hold = useSelection(AllRoutines, { workspace: PI_WORKSPACE });

	const listed: readonly Listed[] =
		hold.kind === "ready"
			? hold.rows.flatMap((row) =>
					row.summary === null ? [] : [{ row, summary: row.summary as unknown as RoutineSummary }],
				)
			: [];

	return { hold, listed, waiting: listed.filter(({ summary }) => needsYou(summary)).length };
}

/** How many routines wait for a person, for the sidebar. */
export function WaitingCount(): ReactNode {
	const { waiting } = useRoutines();

	return waiting === 0 ? null : <span data-routines-waiting="">{waiting}</span>;
}

export function RoutinesPage(): ReactNode {
	const t = useWords();
	const { hold, listed } = useRoutines();
	const [tab, setTab] = useState<Tab>("all");
	const me = useMe();
	const person = me?.kind === "person" ? me.person : undefined;
	const known = usePlaces();
	const places = known ?? [];
	const sheet = useSheet();
	const [filled, setFilled] = useState<Draft>();
	const links = useLinks();
	const more = useAction();
	const now = useNow();
	const names = useTargetNames({ workspaces: listed.map(({ row }) => row.parent) });

	const fits: Record<(typeof TABS)[number], (summary: RoutineSummary) => boolean> = {
		all: () => true,
		needsYou,
		running: isRunning,
		mine: (summary) => summary.person === person,
		off: ({ on, state }) => !on && state !== "paused",
	};

	const templates = tab === "templates";
	const shown = templates ? [] : listed.filter(({ summary }) => fits[tab](summary));
	const groups = Map.groupBy(shown, ({ row }) => row.parent);
	const [first] = places;

	const fill = (template: Template): void => {
		if (first !== undefined) {
			setFilled(draftFrom(template, first.place));
			sheet.open("fill");
		}
	};

	return (
		<div className={styles["screen"]} data-routines-page="">
			<div className={styles["page"]}>
				<header className={styles["header"]}>
					<div className={styles["grow"]}>
						<Heading level={1} size={4}>
							{t("routines")}
						</Heading>
						<p className={styles["quiet"]}>{t("about")}</p>
					</div>
					{first === undefined ? null : (
						<Button
							data-routine-by-hand=""
							hierarchy="secondary"
							iconStart={<AddIcon />}
							onClick={() => {
								sheet.open(templates ? "import" : "new");
							}}
						>
							{templates ? t("importTemplate") : t("byHand")}
						</Button>
					)}
				</header>
				{templates ? null : <AskBox places={places} />}
				{first === undefined && listed.length === 0 ? null : (
					<Tabs.Root
						onValueChange={(next: Tab) => {
							setTab(next);
						}}
						value={tab}
					>
						<Tabs.List aria-label={t("routines")} className={styles["tabs"]}>
							{TABS.filter((each) => each === "all" || listed.length > 0).map((each) => (
								<Tabs.Tab className={styles["tab"]} data-routine-tab={each} key={each} value={each}>
									{t(each)}
									<span className={styles["count"]}>
										{listed.filter(({ summary }) => fits[each](summary)).length}
									</span>
								</Tabs.Tab>
							))}
							{first === undefined ? null : (
								<Tabs.Tab className={styles["tab"]} data-routine-tab="templates" value="templates">
									{t("templates")}
								</Tabs.Tab>
							)}
							<Tabs.Indicator className={styles["indicator"]} />
						</Tabs.List>
					</Tabs.Root>
				)}
				{templates ? <TemplateList onUse={fill} /> : null}
				{hold.kind === "loading" ? <Text>{t("loading")}</Text> : null}
				{hold.kind === "unavailable" ? <Text>{t("notReady")}</Text> : null}
				{hold.kind === "failed" ? <ErrorLine text={hold.error} /> : null}
				{!templates && hold.kind === "ready" && listed.length === 0 ? (
					<Text>{t(known?.length === 0 ? "noPlaceYet" : "noneYet")}</Text>
				) : null}
				{templates || listed.length === 0 ? null : (
					<>
						{shown.length === 0 ? <Text>{t("noneHere")}</Text> : null}
						{[...groups].map(([place, routines]) => (
							<section key={place}>
								<div className={styles["sectionHead"]}>
									<h2>{names.workspaces.get(place)?.name ?? ""}</h2>
								</div>
								<ul className={styles["list"]}>
									{routines.map((each) => (
										<RoutineRow key={each.row.row} now={now} {...each} />
									))}
								</ul>
							</section>
						))}
						{hold.kind === "ready" && hold.moreAfter ? (
							<Button
								hierarchy="tertiary"
								onClick={() => void more.run(async (context) => hold.more(context))}
								pending={more.pending}
							>
								{t("more")}
							</Button>
						) : null}
					</>
				)}
			</div>
			{sheet.isOpen("import") ? (
				<ImportSheet
					onClose={() => {
						sheet.close();
					}}
					onUse={fill}
				/>
			) : null}
			{sheet.isOpen("fill") && filled !== undefined ? (
				<DraftSheet
					fill
					first={filled}
					onClose={() => {
						sheet.close();
					}}
					onSaved={(routine) => {
						links.open({ kind: "workspace", workspace: routine });
					}}
					places={places}
				/>
			) : null}
			{sheet.isOpen("new") && first !== undefined ? (
				<DraftSheet
					first={blankDraft(first.place)}
					onClose={() => {
						sheet.close();
					}}
					onSaved={(routine) => {
						links.open({ kind: "workspace", workspace: routine });
					}}
					places={places}
				/>
			) : null}
		</div>
	);
}

function RoutineRow({ row, summary, now }: Listed & { readonly now: number }): ReactNode {
	const t = useWords();
	const links = useLinks();
	const { on, when, next, state, note, name } = summary;
	const paused = state === "paused";
	const last = state === "none" ? t("notRun") : runWords({ state, note: paused ? "" : note }, t);

	return (
		<li className={styles["runRow"]} data-routine-row={row.name}>
			<a className={styles["row"]} href={links.href({ kind: "workspace", workspace: row.row })}>
				<StateIcon state={state} />
				<span className={styles["grow"]}>
					<b className={styles["cut"]}>{row.name}</b>
					<span className={styles["quiet"]}>{when === "" ? t("onlyByHand") : when}</span>
				</span>
				<span className={styles["lastRun"]}>{last}</span>
				<span className={styles["nextRun"]}>{next > 0 ? comes(next, now, t) : ""}</span>
				<span aria-label={t("runsAs", name)} className={styles["initial"]} role="img" title={t("runsAs", name)}>
					{name.charAt(0).toUpperCase()}
				</span>
			</a>
			<RowSwitch name={row.name} on={on} paused={paused} routine={row.row} rules={summary.rules as RulesId} />
		</li>
	);
}

function RowSwitch({
	routine,
	rules,
	name,
	on,
	paused,
}: {
	readonly routine: WorkspaceId;
	readonly rules: RulesId;
	readonly name: string;
	readonly on: boolean;
	readonly paused: boolean;
}): ReactNode {
	const t = useWords();
	const hold = useThing(Rules, routine, rules, NO_READ);
	const edit = hold.kind === "ready" ? hold.held.can.edit : undefined;
	const action = useAction();

	return (
		<Switch.Root
			aria-label={t("turnedOn", name)}
			checked={on}
			disabled={edit === undefined || paused || action.pending}
			onCheckedChange={(next) => void action.run(async (context) => edit?.turn({ on: next }, context))}
		>
			<Switch.Thumb />
		</Switch.Root>
	);
}
