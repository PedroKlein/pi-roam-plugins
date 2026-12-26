import { Button, ControlAndLabel, Input, Stack } from "@earendil-works/elanor-react";
import { idOf, type Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ChevronRightIcon,
	ErrorLine,
	FolderOpenIcon,
	type Held,
	LanIcon,
	LayersIcon,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	useSheet,
	useThing,
	useThings,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { Profile, ReposKind, Workstream } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./places.module.css";
import { Section } from "./section.tsx";

const CHILDREN = ["children"] as const;
const REPOS = ["repos"] as const;
const NO_READ = [] as const;

/**
 * The places right inside `workspace`; a profile offers New workstream, a workstream shows this only once it has some.
 * `onMap` shows how they connect on a map, when they do.
 */
export function PlacesSection({
	workspace,
	profile,
	mapped,
	onMap,
}: {
	readonly workspace: WorkspaceId;
	readonly profile: boolean;
	readonly mapped: boolean;
	readonly onMap: (() => void) | undefined;
}): JSX.Element | null {
	const { t } = useMessages(messages);
	const hold = useWorkspace(workspace, CHILDREN);

	if (hold.kind !== "ready") {
		return null;
	}

	const inside = hold.held.data.children.rows.filter(
		(row) => row.kind === Profile.name || row.kind === Workstream.name,
	);

	if (!profile && inside.length === 0) {
		return null;
	}

	return (
		<Section
			className={mapped ? styles["narrowOnly"] : undefined}
			title={t("workstreams")}
			actions={
				<>
					{onMap !== undefined && (
						<Button className={styles["wideOnly"]} hierarchy="tertiary" iconStart={<LanIcon />} onClick={onMap}>
							{t("map")}
						</Button>
					)}
					<NewWorkstreamButton workspace={workspace} />
				</>
			}
		>
			{inside.length === 0 ? (
				<p className={styles["empty"]}>{t("noWorkstreams")}</p>
			) : (
				<ul className={styles["list"]}>
					{inside.map((row) => (
						<PlaceRow
							key={row.workspace}
							name={row.name}
							profile={row.kind === Profile.name}
							workspace={row.workspace}
						/>
					))}
				</ul>
			)}
		</Section>
	);
}

export function NewWorkstreamButton({ workspace }: { readonly workspace: WorkspaceId }): JSX.Element | null {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const hold = useWorkspace(workspace, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const makes = useWatch(held?.can.present?.makes);
	const make = held?.can.make;

	if (held === undefined || make === undefined || makes?.includes(Workstream.name) !== true) {
		return null;
	}

	return (
		<>
			<Button
				hierarchy="tertiary"
				iconStart={<AddIcon />}
				onClick={() => {
					sheet.open("new");
				}}
			>
				{t("newWorkstream")}
			</Button>
			{sheet.isOpen("new") && (
				<NewWorkstream
					held={held}
					make={make}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</>
	);
}

type PlaceHeld = Held<typeof Workspace>;

/** Asks for the name first: Roam's own add sheet makes a workstream called "Workstream" at once. */
function NewWorkstream({
	held,
	make,
	onClose,
}: {
	readonly held: PlaceHeld;
	readonly make: NonNullable<PlaceHeld["can"]["make"]>;
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction(held);
	const [name, setName] = useState("");

	const create = async (): Promise<void> => {
		const result = await action.run(async (ctx) =>
			make.makeWorkspace({ kind: Workstream.name, name: name.trim(), input: {} }, ctx),
		);

		if (result.kind === "done") {
			links.open({ kind: "workspace", workspace: result.value.workspace });
		}
	};

	return (
		<SheetFrame title={t("newWorkstream")} onClose={onClose}>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void create();
				}}
			>
				<Stack align="stretch" gap="medium">
					<ControlAndLabel label={t("name")}>
						<Input autoFocus value={name} onValueChange={setName} />
					</ControlAndLabel>
					<Button
						className={styles["ownWidth"]}
						disabled={name.trim() === ""}
						pending={action.pending}
						type="submit"
					>
						{t("create")}
					</Button>
					{action.error !== undefined && <ErrorLine text={action.error} />}
				</Stack>
			</form>
		</SheetFrame>
	);
}

function PlaceRow({
	workspace,
	name,
	profile,
}: {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly profile: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useWorkspace(workspace, CHILDREN);
	const listed = useThings(workspace, { kind: ReposKind });

	const thing =
		listed.kind === "ready"
			? listed.rows.map((row) => idOf(ReposKind, row)).find((id) => id !== undefined)
			: undefined;

	const held = useThing(ReposKind, workspace, thing, REPOS);
	const repos = held.kind === "ready" ? held.held.data.repos.length : 0;

	const sessions =
		hold.kind === "ready"
			? hold.held.data.children.rows.filter((row) => row.kind === SessionWorkspace.name).length
			: 0;

	const counts = [
		...(repos === 0 ? [] : [t("repoCount", repos)]),
		...(sessions === 0 ? [] : [t("sessionCount", sessions)]),
	];

	return (
		<li>
			<a className={styles["row"]} href={links.href({ kind: "workspace", workspace })}>
				{profile ? <LayersIcon className={styles["quiet"]} /> : <FolderOpenIcon className={styles["quiet"]} />}
				<span className={styles["grow"]}>
					<strong>{name}</strong>
					{counts.length > 0 && <span className={styles["hitDetail"]}>{counts.join(", ")}</span>}
				</span>
				<ChevronRightIcon className={styles["chevron"]} />
			</a>
		</li>
	);
}
