import { Button, Composer as Field } from "@earendil-works/elanor-react";
import {
	type Context,
	mayMake,
	sessionOf,
	type Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { type LocationChoice, type SendPart, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CheckIcon,
	ExpandMoreIcon,
	FolderOpenIcon,
	type Held,
	Menu,
	useLinks,
	useMessages,
	usePopup,
	useThings,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { useOpenCommandMenu } from "@earendil-works/pi-roam/v1/web/commands";
import { firstOffered, ModelCommands, ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { LocationPage, MakeDefaultCommand, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	Composer,
	type ComposerHandle,
	type HandOver,
	type SendHow,
	TranscriptColumn,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type JSX, useEffect, useMemo, useRef, useState } from "react";
import { messages } from "../messages.ts";
import { repoWords } from "./connections.ts";
import { useOverlap } from "./overlap.ts";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";
import { type LocalRepo, reposNamed } from "./start-repo.ts";

type Find = NonNullable<ReposHeld["can"]["find"]>;
type Ready = Extract<ReturnType<typeof useNearestDefaults>, { kind: "ready" }>;
type Models = Extract<ReturnType<typeof useSessionModels>, { kind: "ready" }>["rows"];
type MakeTick = NonNullable<Held<typeof Workspace>["can"]["make"]>;

const NO_READ = [] as const;
const DEVICE = { kind: ThisDevice } as const;

/** Where the person said the session starts: a repo of the workstream, or any folder. */
type Pick = { readonly repo: string } | { readonly folder: LocationChoice };

/**
 * A workstream's box for a new session, which starts in the repo the message names or the person picks. Roam's own
 * box, which can't be told a folder, stands in where that choice can't be offered: no repos, no right to the machine's
 * repos, or no model yet (it asks for the sign-in).
 */
export function StartBox({
	workspace,
	repos,
	loading,
}: {
	readonly workspace: WorkspaceId;
	readonly repos: ReposHeld | undefined;
	readonly loading: boolean;
}): JSX.Element {
	const place = useWorkspace(workspace, NO_READ);
	const can = place.kind === "ready" ? place.held.can : undefined;
	const makes = useWatch(can?.present?.makes);
	const offered = useSessionModels(workspace, "new");
	const nearest = useNearestDefaults(workspace);
	const devices = useThings(workspace, DEVICE);
	const device = devices.kind === "ready" ? (devices.rows[0]?.thing as MachineId | undefined) : undefined;
	const make = makes !== undefined && mayMake(makes, SessionWorkspace) ? can?.make : undefined;
	const find = repos?.can.find;

	if (loading || [place, offered, nearest, devices].some(({ kind }) => kind === "loading")) {
		return <div className={styles["startLoading"]} />;
	}

	if (
		repos === undefined ||
		repos.data.repos.length === 0 ||
		find === undefined ||
		make === undefined ||
		device === undefined ||
		nearest.kind !== "ready" ||
		offered.kind !== "ready" ||
		(nearest.defaults?.model ?? firstOffered(offered.rows)) === null
	) {
		return <StartComposer place={workspace} />;
	}

	return (
		<RepoStart
			workspace={workspace}
			held={repos}
			find={find}
			make={make}
			device={device}
			defaults={nearest.defaults}
			models={offered.rows}
		/>
	);
}

function RepoStart({
	workspace,
	held,
	find,
	make,
	device,
	defaults,
	models,
}: {
	readonly workspace: WorkspaceId;
	readonly held: ReposHeld;
	readonly find: Find;
	readonly make: MakeTick;
	readonly device: MachineId;
	readonly defaults: Ready["defaults"];
	readonly models: Models;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { overlap } = useOverlap(held);
	const { repos } = held.data;
	const [local, setLocal] = useState<readonly LocalRepo[] | undefined>(undefined);
	const [pick, setPick] = useState<Pick | undefined>(undefined);
	const [chosen, setChosen] = useState<ModelChoice | undefined>(undefined);
	const model = chosen ?? defaults?.model ?? firstOffered(models);
	const composer = useRef<ComposerHandle>(null);
	const screen = useRef<AbortController>(undefined);

	useEffect(() => {
		const open = new AbortController();
		screen.current = open;

		return () => {
			open.abort();
		};
	}, []);

	useEffect(() => {
		void overlap(async (ctx) => find.local({ query: "" }, ctx)).then((result) => {
			setLocal(result.kind === "done" ? result.value : []);
		});
	}, [find, overlap]);

	const send = async (
		parts: readonly SendPart[],
		_how: SendHow,
		context: Context,
		handOver?: HandOver,
	): Promise<void> => {
		const closing = screen.current?.signal ?? AbortSignal.abort();
		const text = parts.filter((part) => typeof part === "string").join(" ");
		const known = local ?? (await find.local({ query: "" }, withAbortSignal(closing, context)));
		const location = locationOf(pick, namedHere(text, repos, known), known, device);

		const { workspace: made } = await make.makeWorkspace(
			{
				kind: SessionWorkspace.name,
				name: t("newSession"),
				input: {
					model,
					...(defaults?.shared === false ? { shared: false } : {}),
					...(location === undefined ? {} : { location }),
					nameFromFirstMessage: true,
				},
			},
			context,
		);

		const session = sessionOf(made);
		handOver?.(session);

		if (!closing.aborted) {
			links.open({ kind: "workspace", workspace: session });
		}
	};

	const writes = useMemo(() => ({ workspace }), [workspace]);
	const usual = defaults?.location;

	return (
		<AttachDrop to={composer}>
			<TranscriptColumn>
				<div data-places-start={workspace}>
					<ModelCommands models={models} onChange={setChosen} value={model} />
					<MakeDefaultCommand models={models} value={model} workspace={workspace} />
					<Composer
						draft={`start/${workspace}`}
						footer={
							<>
								<ModelPicker
									addProvidersAt={workspace}
									models={models}
									onChange={setChosen}
									value={model}
									variant="ghost"
								/>
								<StartsIn
									workspace={workspace}
									repos={repos}
									local={local ?? []}
									usual={usual ?? null}
									pick={pick}
									onPick={setPick}
								/>
							</>
						}
						ref={composer}
						send={send}
						where={writes}
					/>
				</div>
			</TranscriptColumn>
		</AttachDrop>
	);
}

/** Where the session about to start works and why, as a menu of the workstream's repos. */
function StartsIn({
	workspace,
	repos,
	local,
	usual,
	pick,
	onPick,
}: {
	readonly workspace: WorkspaceId;
	readonly repos: readonly string[];
	readonly local: readonly LocalRepo[];
	readonly usual: LocationChoice | null;
	readonly pick: Pick | undefined;
	readonly onPick: (pick: Pick | undefined) => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const open = useOpenCommandMenu();

	const text = Field.useValue((value) => value.filter((part) => typeof part === "string").join(" "));
	const pathOf = (repo: string): string | undefined => local.find((l) => l.identity === repo)?.path;
	const usualRepo = usual?.kind === "folder" ? repos.find((r) => pathOf(r) === usual.location.folder) : undefined;
	const named = namedHere(text, repos, local);
	const picked = pick !== undefined && "folder" in pick ? pick.folder : undefined;
	const repo = picked === undefined ? (pickedRepo(pick) ?? named[0] ?? usualRepo) : undefined;
	const folder = picked ?? usual;

	const why = (): string | undefined => {
		if (pick !== undefined) {
			return t("startChosen");
		}

		if (named.length > 1) {
			return t("startFirstNamed", named.length);
		}

		return named.length === 1 ? t("startNamed") : undefined;
	};

	const noteOf = (each: string): string | undefined => {
		if (pathOf(each) === undefined) {
			return t("notLocal");
		}

		if (named.includes(each)) {
			return t("startInMessage");
		}

		return each === usualRepo ? t("startUsual") : undefined;
	};

	return (
		<span className={styles["startsIn"]}>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<Button hierarchy="tertiary" iconEnd={<ExpandMoreIcon />} data-places-starts-in="">
							<span className={styles["quiet"]}>{t("startsIn")}</span>{" "}
							<strong>
								{repo === undefined ? folderName(folder, t("scratchFolder")) : repoWords(repo).name}
							</strong>
						</Button>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="start" sideOffset={4}>
						<Menu.Popup>
							{repos.map((each) => (
								<Menu.Item
									key={each}
									disabled={pathOf(each) === undefined}
									icon={each === repo ? <CheckIcon /> : <span />}
									onClick={() => {
										onPick({ repo: each });
									}}
								>
									{repoWords(each).name} <span className={styles["quiet"]}>{noteOf(each)}</span>
								</Menu.Item>
							))}
							{open !== undefined && (
								<Menu.Item
									icon={<FolderOpenIcon />}
									onClick={() => {
										open({
											title: t("anotherFolder"),
											page: (
												<LocationPage
													workspace={workspace}
													value={folder}
													onChange={(choice) => {
														onPick({ folder: choice });
													}}
												/>
											),
										});
									}}
								>
									{t("anotherFolder")}
								</Menu.Item>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			<span className={styles["quiet"]}>{why()}</span>
			{pick !== undefined && (
				<Button
					hierarchy="tertiary"
					onClick={() => {
						onPick(undefined);
					}}
				>
					{t("undo")}
				</Button>
			)}
		</span>
	);
}

function pickedRepo(pick: Pick | undefined): string | undefined {
	return pick !== undefined && "repo" in pick ? pick.repo : undefined;
}

/** The repos `text` names that are on this machine. */
function namedHere(text: string, repos: readonly string[], local: readonly LocalRepo[]): readonly string[] {
	return reposNamed(
		text,
		repos.filter((repo) => local.some((l) => l.identity === repo)),
	);
}

/** Where the session is made; `undefined` leaves it to the workstream's session defaults. */
function locationOf(
	pick: Pick | undefined,
	named: readonly string[],
	local: readonly LocalRepo[],
	machine: MachineId,
): LocationChoice | undefined {
	if (pick !== undefined && "folder" in pick) {
		return pick.folder;
	}

	const repo = pickedRepo(pick) ?? named[0];
	const path = local.find((l) => l.identity === repo)?.path;

	return path === undefined ? undefined : ({ kind: "folder", location: { machine, folder: path } } as LocationChoice);
}

function folderName(choice: LocationChoice | null, scratch: string): string {
	return choice?.kind === "folder" ? (choice.location.folder.split("/").at(-1) ?? "") : scratch;
}
