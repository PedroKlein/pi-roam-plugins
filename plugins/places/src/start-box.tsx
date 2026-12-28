import {
	type Context,
	mayMake,
	sessionOf,
	type ThingListRow,
	type Workspace,
	type WorkspaceId,
	withAbortSignal,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { type SendPart, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Held,
	useLinks,
	useMessages,
	useSheet,
	useThings,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { firstOffered, ModelCommands, ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { MakeDefaultCommand, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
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
import { AddRepoSheet } from "./add-repo.tsx";
import { useOverlap } from "./overlap.ts";
import { ParticipantStart } from "./participant-start.tsx";
import type { IndexHeld } from "./place-screen.tsx";
import styles from "./places.module.css";
import type { ReposHeld } from "./repos-section.tsx";
import { type Pick, SANDBOX, type StartMachine, startPlace } from "./start-place.ts";
import type { LocalRepo } from "./start-repo.ts";
import { StartWhere } from "./start-where.tsx";

type Find = NonNullable<ReposHeld["can"]["find"]>;
type Ready = Extract<ReturnType<typeof useNearestDefaults>, { kind: "ready" }>;
type Models = Extract<ReturnType<typeof useSessionModels>, { kind: "ready" }>["rows"];
type MakeTick = NonNullable<Held<typeof Workspace>["can"]["make"]>;

const NO_READ = [] as const;
const DEVICE = { kind: ThisDevice } as const;
const SANDBOXES = { kind: { kind: "thing", name: SANDBOX } } as const;

/**
 * A workstream's box for a new session, which starts in the repo the message names or the person picks. Roam's own
 * box, which can't be told a folder, stands in where that choice can't be offered: no repos, no machine that has them,
 * or no model yet (it asks for the sign-in). `ParticipantStart` is the box of those who may make no session.
 */
export function StartBox({
	workspace,
	index,
	repos,
	loading,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly repos: ReposHeld | undefined;
	readonly loading: boolean;
}): JSX.Element {
	const place = useWorkspace(workspace, NO_READ);
	const can = place.kind === "ready" ? place.held.can : undefined;
	const makes = useWatch(can?.present?.makes);
	const offered = useSessionModels(workspace, "new");
	const nearest = useNearestDefaults(workspace);
	const devices = useThings(workspace, DEVICE);
	const sandboxes = useThings(workspace, SANDBOXES);
	const machines = [...usable(devices), ...usable(sandboxes)].map(startMachine);
	const make = makes !== undefined && mayMake(makes, SessionWorkspace) ? can?.make : undefined;
	const find = repos?.can.find;

	if (loading || [place, offered, nearest, devices, sandboxes].some(({ kind }) => kind === "loading")) {
		return <div className={styles["startLoading"]} />;
	}

	if (make === undefined && repos !== undefined && nearest.kind === "ready") {
		return (
			<ParticipantStart
				workspace={workspace}
				index={index}
				repos={repos.data.repos}
				model={modelName(nearest.defaults, offered.kind === "ready" ? offered.rows : [])}
			/>
		);
	}

	if (
		repos === undefined ||
		repos.data.repos.length === 0 ||
		find === undefined ||
		make === undefined ||
		machines.length === 0 ||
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
			machines={machines}
			defaults={nearest.defaults}
			models={offered.rows}
		/>
	);
}

function modelName(defaults: Ready["defaults"], models: Models): string | undefined {
	const id = (defaults?.model ?? firstOffered(models))?.model;

	return models.flatMap((row) => row.models).find(({ model }) => model === id)?.name ?? id;
}

function usable(things: ReturnType<typeof useThings>): readonly ThingListRow[] {
	return things.kind === "ready"
		? things.rows.filter((row) => row.available && !row.hidden && row.ticks.includes("use"))
		: [];
}

function startMachine({ thing, kind, name }: ThingListRow): StartMachine {
	const machine = thing as MachineId;

	return kind === ThisDevice.name ? { machine } : { machine, sandbox: name };
}

function RepoStart({
	workspace,
	held,
	find,
	make,
	machines,
	defaults,
	models,
}: {
	readonly workspace: WorkspaceId;
	readonly held: ReposHeld;
	readonly find: Find;
	readonly make: MakeTick;
	readonly machines: readonly StartMachine[];
	readonly defaults: Ready["defaults"];
	readonly models: Models;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { overlap } = useOverlap(held);
	const { repos } = held.data;
	const [local, setLocal] = useState<readonly LocalRepo[] | undefined>(undefined);
	const [pick, setPick] = useState<Pick | undefined>(undefined);
	const [cloning, setCloning] = useState<string | undefined>(undefined);
	const [on, setOn] = useState<MachineId | undefined>(undefined);
	const [chosen, setChosen] = useState<ModelChoice | undefined>(undefined);
	const model = chosen ?? defaults?.model ?? firstOffered(models);
	const usual = defaults?.location ?? null;
	const clones = machines.some(({ sandbox }) => sandbox === undefined);
	const sheet = useSheet();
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

	const cloned = async (repo: string, context: Context): Promise<LocalRepo> => {
		setCloning(repo);

		try {
			return { identity: repo, path: await find.clone({ repo }, context) };
		} finally {
			setCloning(undefined);
		}
	};

	const pickAdded = async (repo: string): Promise<void> => {
		const result = await overlap(async (ctx) => find.local({ query: "" }, ctx));
		sheet.close();

		if (result.kind === "done") {
			setLocal(result.value);
			setPick({ repo });
		}
	};

	const send = async (
		parts: readonly SendPart[],
		_how: SendHow,
		context: Context,
		handOver?: HandOver,
	): Promise<void> => {
		const closing = screen.current?.signal ?? AbortSignal.abort();
		const text = parts.filter((part) => typeof part === "string").join(" ");
		let known = local ?? (await find.local({ query: "" }, withAbortSignal(closing, context)));

		if (pick !== undefined && "repo" in pick && !known.some(({ identity }) => identity === pick.repo)) {
			known = [...known, await cloned(pick.repo, context)];
			setLocal(known);
		}

		const { location } = startPlace({ text, repos, local: known, machines, usual, pick, on });

		const { workspace: made } = await make.makeWorkspace(
			{
				kind: SessionWorkspace.name,
				name: t("newSession"),
				input: {
					model,
					...(defaults?.shared === false ? { shared: false } : {}),
					...(location === usual || location === null ? {} : { location }),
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
								<StartWhere
									workspace={workspace}
									repos={repos}
									local={local}
									clones={clones}
									cloning={cloning}
									onFind={
										clones
											? () => {
													sheet.open("find");
												}
											: undefined
									}
									machines={machines}
									usual={usual}
									pick={pick}
									on={on}
									onPick={(next) => {
										setPick(next);

										if (next !== undefined && "folder" in next) {
											setOn(undefined);
										}
									}}
									onMachine={setOn}
								/>
							</>
						}
						ref={composer}
						send={send}
						where={writes}
					/>
					{sheet.isOpen("find") && (
						<AddRepoSheet
							find={find}
							held={held}
							onAdded={(repo) => void pickAdded(repo)}
							onClose={() => {
								sheet.close();
							}}
						/>
					)}
				</div>
			</TranscriptColumn>
		</AttachDrop>
	);
}
