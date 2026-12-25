import { Button, Heading, Input, Stack, Tabs, Text } from "@earendil-works/elanor-react";
import { type IdOf, idOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	type Held,
	useAction,
	useMessages,
	useThing,
	useThings,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useRef, useState } from "react";
import { ConfigKind, IndexKind, MemoryKind, ReposKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { ConfigScreen } from "./config-screen.tsx";
import { MemoryScreen } from "./memory-screen.tsx";
import { ReposScreen } from "./repos-screen.tsx";

interface Detail {
	readonly kind: string;
	readonly path: string;
	readonly fileId: string;
	readonly configFolder: string;
	readonly config: string;
	readonly memory: string;
	readonly repos: string;
}

const NO_READ = [] as const;

/** A profile's or workstream's one screen: Overview (with import and export), Memory, Repos and Config tabs. */
export function PlaceScreen({ workspace }: WorkspaceViewProps): JSX.Element {
	const { t } = useMessages(messages);
	const listed = useThings(workspace, { kind: IndexKind });

	const index =
		listed.kind === "ready"
			? listed.rows.map((row) => idOf(IndexKind, row)).find((id) => id !== undefined)
			: undefined;

	const held = useThing(IndexKind, workspace, index, NO_READ);

	if (held.kind !== "ready") {
		return <Text>{held.kind === "loading" ? "…" : t("noIndex")}</Text>;
	}

	return <PlaceBody workspace={workspace} index={held.held} />;
}

type IndexHeld = Held<(typeof IndexKind)["contract"]>;

function PlaceBody({ workspace, index }: { readonly workspace: WorkspaceId; readonly index: IndexHeld }): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(index);
	const [detail, setDetail] = useState<Detail | undefined>(undefined);
	const read = index.can.read;

	const asked = useRef<WorkspaceId | undefined>(undefined);

	useEffect(() => {
		// The place's things are made with it: one read per place.
		if (read === undefined || asked.current === workspace) {
			return;
		}

		asked.current = workspace;

		void action
			.run(async (ctx) => read.place({ workspace }, ctx))
			.then((result) => {
				if (result.kind === "done") {
					setDetail(result.value);
				}
			});
	}, [workspace, read, action]);

	if (detail === undefined) {
		return action.error === undefined ? <Text>…</Text> : <ErrorLine text={action.error} />;
	}

	return (
		<Tabs.Root defaultValue="overview">
			<Tabs.List aria-label={detail.path}>
				<Tabs.Tab value="overview">{t("overview")}</Tabs.Tab>
				{detail.memory !== "" && <Tabs.Tab value="memory">{t("memory")}</Tabs.Tab>}
				{detail.repos !== "" && <Tabs.Tab value="repos">{t("repos")}</Tabs.Tab>}
				<Tabs.Tab value="config">{t("config")}</Tabs.Tab>
				<Tabs.Indicator />
			</Tabs.List>
			<Tabs.Panel value="overview">
				<Overview workspace={workspace} detail={detail} index={index} />
			</Tabs.Panel>
			{detail.memory !== "" && (
				<Tabs.Panel value="memory">
					<MemoryTab workspace={workspace} thing={detail.memory as IdOf<typeof MemoryKind>} />
				</Tabs.Panel>
			)}
			{detail.repos !== "" && (
				<Tabs.Panel value="repos">
					<ReposTab workspace={workspace} thing={detail.repos as IdOf<typeof ReposKind>} />
				</Tabs.Panel>
			)}
			<Tabs.Panel value="config">
				{detail.config === "" ? (
					<Text>{t("noFolder")}</Text>
				) : (
					<ConfigTab workspace={workspace} thing={detail.config as IdOf<typeof ConfigKind>} />
				)}
			</Tabs.Panel>
		</Tabs.Root>
	);
}

/** Where the place is, its `place.json` id, and import into it or export it, for those who may. */
function Overview({
	workspace,
	detail,
	index,
}: {
	readonly workspace: WorkspaceId;
	readonly detail: Detail;
	readonly index: IndexHeld;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(index);
	const files = index.can.files;
	const [exportTo, setExportTo] = useState("");
	const [importFrom, setImportFrom] = useState("");
	const [lines, setLines] = useState<readonly string[]>([]);

	const runExport = async (memory: boolean): Promise<void> => {
		if (files === undefined || exportTo.trim() === "") {
			return;
		}

		const result = await action.run(async (ctx) =>
			files.exportPlace({ workspace, folder: exportTo.trim(), memory }, ctx),
		);

		if (result.kind === "done") {
			setLines(result.value.folders.map((f) => `✓ ${f}`));
		}
	};

	const runImport = async (): Promise<void> => {
		if (files === undefined || importFrom.trim() === "") {
			return;
		}

		const result = await action.run(async (ctx) =>
			files.importFolder({ folder: importFrom.trim(), parent: workspace }, ctx),
		);

		if (result.kind === "done") {
			const { made, updated, problems } = result.value;

			setLines([
				...made.map((p) => `${t("made")}: ${p}`),
				...updated.map((p) => `${t("updated")}: ${p}`),
				...problems.map((p) => `⚠ ${p}`),
			]);
		}
	};

	return (
		<Stack gap="medium">
			<Text>{detail.path}</Text>
			<Text>
				{detail.kind === "profile" ? t("profile") : t("workstream")}
				{detail.fileId === "" ? "" : ` · place.json id ${detail.fileId}`}
			</Text>
			<Text>
				{t("folder")}: {detail.configFolder === "" ? "—" : detail.configFolder}
			</Text>
			{files !== undefined && (
				<Stack gap="small">
					<Heading level={3}>{t("export")}</Heading>
					<Input placeholder={t("exportTo")} value={exportTo} onValueChange={setExportTo} />
					<Stack direction="row" gap="small">
						<Button pending={action.pending} onClick={() => void runExport(false)}>
							{t("export")}
						</Button>
						<Button hierarchy="secondary" pending={action.pending} onClick={() => void runExport(true)}>
							{t("exportMemory")}
						</Button>
					</Stack>
					<Heading level={3}>{t("import")}</Heading>
					<Input placeholder={t("importFrom")} value={importFrom} onValueChange={setImportFrom} />
					<Button pending={action.pending} onClick={() => void runImport()}>
						{t("import")}
					</Button>
				</Stack>
			)}
			{lines.map((line) => (
				<Text key={line}>{line}</Text>
			))}
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Stack>
	);
}

function MemoryTab({
	workspace,
	thing,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: IdOf<typeof MemoryKind>;
}): JSX.Element {
	const held = useThing(MemoryKind, workspace, thing, ["text"] as const);

	return held.kind === "ready" ? <MemoryScreen held={held.held} /> : <Text>…</Text>;
}

function ReposTab({
	workspace,
	thing,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: IdOf<typeof ReposKind>;
}): JSX.Element {
	const held = useThing(ReposKind, workspace, thing, ["repos", "references", "connections"] as const);

	return held.kind === "ready" ? <ReposScreen held={held.held} /> : <Text>…</Text>;
}

function ConfigTab({
	workspace,
	thing,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: IdOf<typeof ConfigKind>;
}): JSX.Element {
	const held = useThing(ConfigKind, workspace, thing, ["folder", "report"] as const);

	return held.kind === "ready" ? <ConfigScreen held={held.held} /> : <Text>…</Text>;
}
