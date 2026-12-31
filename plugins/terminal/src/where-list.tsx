// The folders to open an app in, by the names people know: repos and branches, not paths.
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, FolderIcon, useAction, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { type KeyboardEvent, type ReactNode, useEffect, useEffectEvent, useState } from "react";
import type { Checkout, Checkouts } from "../contract.ts";
import { BranchIcon } from "./icons.tsx";
import { Rows, Search } from "./open-list.tsx";
import type { SessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { useWords, type Words } from "./words.ts";

const INFO = ["info"] as const;

export interface Where {
	/** Where Pi works, in words. */
	readonly now: string | undefined;
	readonly checkouts: Checkouts | undefined;
	/** The workstream, or whatever place the session is in. */
	readonly place: string | undefined;
}

export function useWhere({ runner, works, session }: SessionHere): Where {
	const looking = useAction();
	const [checkouts, setCheckouts] = useState<Checkouts>();
	const own = useWorkspace(session, INFO);
	const parent = own.kind === "ready" ? own.held.data.info.parent : null;
	const around = useWorkspace(parent ?? undefined, INFO);
	const canLook = runner?.can.configure !== undefined && works !== null;

	const look = useEffectEvent((): void => {
		void looking
			.overlap(async (ctx) => runner?.can.configure?.checkouts({}, ctx))
			.then((found) => {
				if (found.kind === "done") {
					setCheckouts(found.value);
				}
			});
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: the folder isn't read, it says when to look again.
	useEffect(() => {
		if (canLook) {
			look();
		}
	}, [canLook, works?.folder, works?.machine]);

	const here = checkouts?.here;
	const folder = works?.folder.split("/").at(-1);

	return {
		now: here === undefined ? folder : [here.name, here.branch].filter((part) => part !== undefined).join(", "),
		checkouts,
		place: around.kind === "ready" ? around.held.data.info.name : undefined,
	};
}

interface Folder {
	readonly key: string;
	readonly group: string;
	readonly name: string;
	readonly branch: string;
	readonly note: string;
	/** Nothing: one that isn't on this machine. */
	readonly folder: string | undefined;
}

interface WhereListProps {
	readonly name: string;
	readonly here: SessionHere;
	readonly where: Where;
	readonly error: string | undefined;
	readonly search: Parameters<typeof Search>[0]["search"];
	readonly onPick: (location: Location, isOther: boolean) => void;
}

export function WhereList({ name, here, where, error, search, onPick }: WhereListProps): ReactNode {
	const t = useWords();
	const [query, setQuery] = useState("");
	const [chosen, setChosen] = useState(0);
	const [isBrowsing, setBrowsing] = useState(false);
	const { works, session, machineOf, anyMachine } = here;
	const machine = works?.machine ?? anyMachine;
	const typed = query.trim().toLowerCase();

	const folders = foldersOf(where, t).filter((folder) =>
		`${folder.name} ${folder.branch}`.toLowerCase().includes(typed),
	);

	const count = folders.length + 1;
	const at = Math.min(chosen, count - 1);

	if (machine === undefined) {
		return <ErrorLine text={t("mayNotOpen")} />;
	}

	const pick = (folder: string, isOther: boolean): void => {
		onPick({ machine, folder: folder as Location["folder"] }, isOther);
	};

	const choose = (index: number, isOther: boolean): void => {
		const folder = folders[index];

		if (folder === undefined) {
			setBrowsing(true);
		} else if (folder.folder !== undefined) {
			pick(folder.folder, isOther);
		}
	};

	const onKey = (event: KeyboardEvent): void => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setChosen((at + (event.key === "ArrowDown" ? 1 : count - 1)) % count);
		} else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
			event.preventDefault();
			choose(at, event.metaKey || event.ctrlKey);
		}
	};

	const isFromPlaces = (where.checkouts?.workstream ?? null) !== null;

	return (
		<>
			<Search
				label={t("openIn", name)}
				onChange={(next) => {
					setQuery(next);
					setChosen(0);
				}}
				onKey={onKey}
				search={search}
				value={query}
			/>
			<ErrorLine text={error} />
			<Rows
				at={at}
				empty={t("nothingFound")}
				onChoose={choose}
				onPoint={setChosen}
				rows={[
					...folders.map((folder) => ({
						key: folder.key,
						group: folder.group,
						isOff: folder.folder === undefined,
						content: (
							<>
								<BranchIcon />
								<b>{folder.name}</b>
								<span>{folder.branch}</span>
								<span className={styles["space"]} />
								<span>{folder.note}</span>
							</>
						),
					})),
					{
						key: "another",
						group: t("elsewhere"),
						isOff: false,
						content: (
							<>
								<FolderIcon />
								<b>{t("anotherFolder")}</b>
							</>
						),
					},
				]}
			/>
			<footer className={styles["listFoot"]}>
				{t(isFromPlaces ? "onMachinePlaces" : "onMachine", machineOf({ machine }))}
			</footer>
			{isBrowsing ? (
				<FolderPicker
					machine={machine}
					onClose={() => {
						setBrowsing(false);
					}}
					onPick={(path) => {
						setBrowsing(false);
						pick(path, false);
					}}
					{...(works !== null && { start: works.folder })}
					workspace={session}
				/>
			) : null}
		</>
	);
}

function foldersOf({ checkouts, place }: Where, t: Words): readonly Folder[] {
	const { here, more = [], repos = [] } = checkouts ?? {};

	const folderOf = (group: string, checkout: Checkout, note: string): Folder => ({
		key: checkout.folder,
		group,
		name: checkout.name,
		branch: checkout.branch ?? "",
		note,
		folder: checkout.folder,
	});

	const changesOf = ({ changed, usual }: Checkout): string => {
		if (usual) {
			return changed === 0 ? t("usualFolder") : t("usualChanged", changed);
		}

		return changed === 0 ? "" : t("changed", changed);
	};

	const group = place === undefined ? t("otherRepos") : t("otherReposOf", place);

	return [
		...(here === undefined
			? []
			: [
					folderOf(
						t("thisSession"),
						here,
						here.changed === 0 ? t("worksHere") : t("worksHereChanged", here.changed),
					),
				]),
		...more.map((checkout) => folderOf(t("moreOf", checkout.name), checkout, changesOf(checkout))),
		...repos.map(({ repo, checkout }) =>
			checkout === null
				? {
						key: repo,
						group,
						name: repo.split("/").at(-1) ?? repo,
						branch: "",
						note: t("notHere"),
						folder: undefined,
					}
				: folderOf(group, checkout, checkout.changed === 0 ? "" : t("changed", checkout.changed)),
		),
	];
}
