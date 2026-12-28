import { Button, Composer as Field } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";
import {
	CheckIcon,
	DownloadIcon,
	ExpandMoreIcon,
	FolderOpenIcon,
	LockIcon,
	Menu,
	SearchIcon,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { useOpenCommandMenu } from "@earendil-works/pi-roam/v1/web/commands";
import { LocationPage } from "@earendil-works/pi-roam/v1/web/sessions";
import type { JSX } from "react";
import { messages } from "../messages.ts";
import { repoWords } from "./connections.ts";
import styles from "./places.module.css";
import { type Pick, type StartMachine, startPlace } from "./start-place.ts";
import type { LocalRepo } from "./start-repo.ts";

/** Where the session about to start works and why: a menu of the workstream's repos, and one of the machines. */
export function StartWhere({
	workspace,
	repos,
	local,
	clones,
	cloning,
	machines,
	usual,
	pick,
	on,
	onPick,
	onMachine,
	onFind,
}: {
	readonly workspace: WorkspaceId;
	readonly repos: readonly string[];
	/** None while they are being read. */
	readonly local: readonly LocalRepo[] | undefined;
	/** Whether the person may clone the repos that aren't local. */
	readonly clones: boolean;
	/** The repo being cloned for the message just sent. */
	readonly cloning: string | undefined;
	readonly machines: readonly StartMachine[];
	readonly usual: LocationChoice | null;
	readonly pick: Pick | undefined;
	readonly on: MachineId | undefined;
	readonly onPick: (pick: Pick | undefined) => void;
	readonly onMachine: (machine: MachineId) => void;
	readonly onFind: (() => void) | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const open = useOpenCommandMenu();
	const text = Field.useValue((value) => value.filter((part) => typeof part === "string").join(" "));
	const start = startPlace({ text, repos, local: local ?? [], machines, usual, pick, on });
	const { named, repo, usualRepo, location, runsOn } = start;
	const isLocal = (each: string): boolean => local?.some((l) => l.identity === each) === true;
	const picks = (each: string): boolean => local !== undefined && (clones || isLocal(each));

	const away = clones && local !== undefined ? repos.filter((each) => !isLocal(each)) : [];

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
		if (local === undefined) {
			return t("checkingRepos");
		}

		if (!isLocal(each)) {
			return clones ? undefined : t("notLocal");
		}

		if (named.includes(each)) {
			return t("startInMessage");
		}

		return each === usualRepo ? t("startUsual") : undefined;
	};

	const item = (each: string): JSX.Element => (
		<Menu.Item
			key={each}
			disabled={!picks(each)}
			icon={each === repo ? <CheckIcon /> : <span />}
			onClick={() => {
				onPick({ repo: each });
			}}
		>
			{repoWords(each).name} <span className={styles["quiet"]}>{noteOf(each)}</span>
		</Menu.Item>
	);

	return (
		<span className={styles["startsIn"]}>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<Button hierarchy="tertiary" iconEnd={<ExpandMoreIcon />} data-places-starts-in="">
							<span className={styles["quiet"]}>{t("startsIn")}</span>{" "}
							{repo !== undefined && local !== undefined && !isLocal(repo) && <DownloadIcon />}{" "}
							<strong>
								{repo === undefined ? folderName(location, t("scratchFolder")) : repoWords(repo).name}
							</strong>
						</Button>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="start" sideOffset={4}>
						<Menu.Popup>
							{away.length === 0 ? (
								repos.map(item)
							) : (
								<>
									{away.length < repos.length && (
										<Menu.Group>
											<Menu.GroupLabel className={styles["startGroup"]}>{t("onThisDevice")}</Menu.GroupLabel>
											{repos.filter(isLocal).map(item)}
										</Menu.Group>
									)}
									{away.length < repos.length && <Menu.Separator />}
									<Menu.Group>
										<Menu.GroupLabel className={styles["startGroup"]}>{t("clonedAtStart")}</Menu.GroupLabel>
										{away.map(item)}
									</Menu.Group>
									<Menu.Separator />
								</>
							)}
							{onFind !== undefined && (
								<Menu.Item icon={<SearchIcon />} onClick={onFind}>
									{t("findRepo")}
								</Menu.Item>
							)}
							{open !== undefined && (
								<Menu.Item
									icon={<FolderOpenIcon />}
									onClick={() => {
										open({
											title: t("anotherFolder"),
											page: (
												<LocationPage
													workspace={workspace}
													value={location}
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
			{cloning === undefined ? (
				<span className={styles["quiet"]}>{why()}</span>
			) : (
				<output>{t("cloningRepo", repoWords(cloning).name)}</output>
			)}
			{pick !== undefined && cloning === undefined && (
				<Button
					hierarchy="tertiary"
					onClick={() => {
						onPick(undefined);
					}}
				>
					{t("undo")}
				</Button>
			)}
			{runsOn !== undefined && machines.some(({ sandbox }) => sandbox !== undefined) && (
				<RunsOn machines={machines} value={runsOn} usual={start.usualMachine} onChange={onMachine} />
			)}
		</span>
	);
}

function RunsOn({
	machines,
	value,
	usual,
	onChange,
}: {
	readonly machines: readonly StartMachine[];
	readonly value: StartMachine;
	readonly usual: MachineId | undefined;
	readonly onChange: (machine: MachineId) => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const label = <span className={styles["quiet"]}>{t("runsOn")}</span>;
	const name = <strong>{value.sandbox ?? t("thisDevice")}</strong>;

	const lineOf = ({ machine, sandbox }: StartMachine): string => {
		const line = sandbox === undefined ? t("onOwnFolder") : t("onCopy");

		return machine === usual ? t("onUsual", line) : line;
	};

	if (machines.length === 1) {
		return (
			<span className={styles["onlyMachine"]} data-places-runs-on="">
				{label} {name} <LockIcon />
				<span className={styles["quiet"]}>{t("onlyMachine")}</span>
			</span>
		);
	}

	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<Button hierarchy="tertiary" iconEnd={<ExpandMoreIcon />} data-places-runs-on="">
						{label} {name}
					</Button>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup>
						{machines.map((each) => (
							<Menu.Item
								key={each.machine}
								icon={each === value ? <CheckIcon /> : <span />}
								onClick={() => {
									onChange(each.machine);
								}}
							>
								<span className={styles["machine"]}>
									{each.sandbox ?? t("thisDevice")}
									<span className={styles["quiet"]}>{lineOf(each)}</span>
								</span>
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

function folderName(choice: LocationChoice | null, scratch: string): string {
	return choice?.kind === "folder" ? (choice.location.folder.split("/").at(-1) ?? "") : scratch;
}
