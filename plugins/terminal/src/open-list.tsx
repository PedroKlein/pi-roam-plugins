// What a person opens from: what runs, the saved apps, a shell or a typed command, and in which folder.
import { IconButton, Modal } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	CloseIcon,
	ErrorLine,
	KeyboardArrowDownIcon,
	SearchIcon,
	TerminalIcon,
	useAction,
	useCommandKeys,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import {
	appleDevice,
	closeModalRoute,
	type ModalRouteProps,
	openModalRoute,
	useOverlayCommandScope,
} from "@earendil-works/pi-roam/v1/web/kit";
import { type KeyboardEvent, type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import type { App } from "../contract.ts";
import { commandOf, ROAMS_SHELL } from "./app-commands.tsx";
import { programOf } from "./apps.ts";
import { type PlaceApps, useAppsHere } from "./apps-here.ts";
import { BranchIcon } from "./icons.tsx";
import { type Openable, runningAt, SHELL } from "./opening.ts";
import { AppsRoute, type openRoute, showTerminal } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { useOpen } from "./use-open.ts";
import { useWhere, WhereList } from "./where-list.tsx";
import { nameOf, useWords, type Words } from "./words.ts";

type Route = ReturnType<typeof openRoute.parse> & object;

export function OpenList({ route, close }: ModalRouteProps<Route["value"]>): ReactNode {
	const { session, app } = route.value;
	const t = useWords();
	const { ref } = useOverlayCommandScope();
	const here = useSessionHere(session);
	const places = useAppsHere(session);
	const search = useRef<HTMLInputElement>(null);
	const [picking, setPicking] = useState<Openable>();

	return (
		<Modal.Root
			onOpenChange={(isOpen, { reason }) => {
				if (reason === "escape-key" && picking !== undefined) {
					setPicking(undefined);
				} else if (!isOpen) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport className={styles["listViewport"]} data-narrow={useNarrowViewport()}>
					<Modal.Popup
						aria-label={t("openTerminal")}
						className={styles["list"]}
						data-terminal-list=""
						initialFocus={search}
						ref={ref}
					>
						{here === undefined || places === undefined ? null : (
							<All
								here={here}
								onPicking={setPicking}
								picking={picking ?? askedOf(app, places, t)}
								places={places}
								search={search}
								session={session}
							/>
						)}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

interface Item {
	readonly key: string;
	readonly group: string;
	readonly name: string;
	readonly hint: string;
	readonly opens: Openable;
	readonly shows: App["shows"];
	/** One that runs already is only shown. */
	readonly show?: (shows: App["shows"]) => void;
	readonly app?: App;
	readonly isMissing?: boolean;
}

interface AllProps {
	readonly here: SessionHere;
	readonly places: readonly PlaceApps[];
	readonly session: SessionId;
	/** What the person picks a folder for. */
	readonly picking: Openable | undefined;
	readonly onPicking: (opens: Openable) => void;
	readonly search: React.RefObject<HTMLInputElement | null>;
}

function All({ here, places, session, picking, onPicking, search }: AllProps): ReactNode {
	const t = useWords();
	const where = useWhere(here);
	const missing = useMissing(here, places);
	const { open, action } = useOpen(here);
	const [query, setQuery] = useState("");
	const [chosen, setChosen] = useState(0);
	const items = itemsOf({ here, places, query, missing, t });
	const at = Math.min(chosen, Math.max(0, items.length - 1));
	const item = items[at];

	const isPicking = picking !== undefined;

	// biome-ignore lint/correctness/useExhaustiveDependencies: `isPicking` isn't read, each of the two lists has a field.
	useEffect(() => {
		search.current?.focus();
	}, [search, isPicking]);

	const start = async (opens: Openable, shows: App["shows"], location?: Location): Promise<void> => {
		if (location === undefined && opens.repo === undefined && here.works === null) {
			onPicking(opens);
		} else {
			await open(opens, shows, location);
		}
	};

	const choose = (each: Item, shows: App["shows"]): void => {
		if (each.show !== undefined) {
			each.show(shows);
		} else if (each.isMissing !== true) {
			void start(each.opens, shows);
		}
	};

	if (isPicking) {
		const shows = items.find(({ opens }) => opens.name === picking.name)?.shows ?? "window";

		return (
			<WhereList
				error={action.error}
				here={here}
				name={picking.name}
				onPick={(location, isOther) => void start(picking, isOther ? other(shows) : shows, location)}
				search={search}
				where={where}
			/>
		);
	}

	const onKey = (event: KeyboardEvent): void => {
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			setChosen((at + (event.key === "ArrowDown" ? 1 : items.length - 1)) % Math.max(1, items.length));
		} else if (event.key === "Enter" && item !== undefined && !event.nativeEvent.isComposing) {
			event.preventDefault();
			choose(item, event.metaKey || event.ctrlKey ? other(item.shows) : item.shows);
		}
	};

	return (
		<>
			<Search
				label={t("findApp")}
				onChange={(next) => {
					setQuery(next);
					setChosen(0);
				}}
				onKey={onKey}
				search={search}
				value={query}
			/>
			<div className={styles["where"]}>
				<span>{t("opensIn")}</span>
				<button
					className={styles["whereNow"]}
					data-terminal-where=""
					onClick={() => {
						onPicking(item?.opens ?? { name: t("shell") });
					}}
					type="button"
				>
					<BranchIcon />
					<span>{where.now ?? t("pickFolder")}</span>
					<KeyboardArrowDownIcon />
				</button>
				<span className={styles["space"]} />
				{here.works === null ? null : <span className={styles["wide"]}>{t("whereWorks")}</span>}
			</div>
			<ErrorLine text={action.error} />
			<Rows
				at={at}
				empty={t("nothingFound")}
				onChoose={(index, isOther) => {
					const each = items[index];

					if (each !== undefined) {
						choose(each, isOther ? other(each.shows) : each.shows);
					}
				}}
				onPoint={setChosen}
				rows={items.map((each) => ({
					key: each.key,
					group: each.group,
					isOff: each.isMissing === true,
					content: <ItemRow item={each} />,
				}))}
			/>
			<footer className={styles["listFoot"]}>
				<span className={styles["wide"]}>
					<kbd className={styles["key"]}>Enter</kbd>
					<span>{t(item?.shows === "beside" ? "opensBeside" : "opensWindow")}</span>
					<kbd className={styles["key"]}>{appleDevice() ? "⌘ Enter" : "Ctrl Enter"}</kbd>
					<span>{t(item?.shows === "beside" ? "opensWindow" : "opensBeside")}</span>
				</span>
				<span className={styles["space"]} />
				<button
					className={styles["link"]}
					data-terminal-edit=""
					onClick={() => {
						openModalRoute(AppsRoute, [session]);
					}}
					type="button"
				>
					{t("editApps")}
				</button>
			</footer>
		</>
	);
}

const other = (shows: App["shows"]): App["shows"] => (shows === "window" ? "beside" : "window");

interface SearchProps {
	readonly label: string;
	readonly value: string;
	readonly onChange: (value: string) => void;
	readonly onKey: (event: KeyboardEvent) => void;
	readonly search: AllProps["search"];
}

export function Search({ label, value, onChange, onKey, search }: SearchProps): ReactNode {
	const t = useWords();
	const isNarrow = useNarrowViewport();

	return (
		<label className={styles["search"]}>
			<SearchIcon />
			<input
				aria-label={label}
				autoCapitalize="off"
				autoComplete="off"
				onChange={(event) => {
					onChange(event.target.value);
				}}
				onKeyDown={onKey}
				placeholder={label}
				ref={search}
				spellCheck={false}
				value={value}
			/>
			{isNarrow ? (
				<IconButton
					aria-label={t("close")}
					hierarchy="tertiary"
					onClick={() => {
						closeModalRoute();
					}}
				>
					<CloseIcon />
				</IconButton>
			) : null}
		</label>
	);
}

interface RowsProps {
	readonly rows: readonly {
		readonly key: string;
		readonly group: string;
		readonly isOff: boolean;
		readonly content: ReactNode;
	}[];
	readonly at: number;
	readonly empty: string;
	readonly onPoint: (index: number) => void;
	readonly onChoose: (index: number, isOther: boolean) => void;
}

/** A list the arrow keys walk through while the focus stays in the search field. */
export function Rows({ rows, at, empty, onPoint, onChoose }: RowsProps): ReactNode {
	const list = useRef<HTMLDivElement>(null);

	useEffect(() => {
		list.current?.querySelector(`[data-index="${String(at)}"]`)?.scrollIntoView({ block: "nearest" });
	}, [at]);

	return (
		<div className={styles["rows"]} ref={list} role="listbox">
			{rows.length === 0 ? <p className={styles["none"]}>{empty}</p> : null}
			{rows.map(({ key, group, isOff, content }, index) => (
				<div key={key}>
					{group === rows[index - 1]?.group ? null : <h3>{group}</h3>}
					<button
						aria-disabled={isOff}
						aria-selected={index === at}
						className={styles["row"]}
						data-index={index}
						onClick={(event) => {
							onChoose(index, event.metaKey || event.ctrlKey);
						}}
						onPointerMove={() => {
							onPoint(index);
						}}
						role="option"
						tabIndex={-1}
						type="button"
					>
						{content}
					</button>
				</div>
			))}
		</div>
	);
}

function ItemRow({ item: { name, hint, app, opens, show, isMissing } }: { readonly item: Item }): ReactNode {
	const t = useWords();
	const isShell = show === undefined && opens.command === undefined;

	return (
		<>
			<TerminalIcon />
			<b>{name}</b>
			<code>{hint}</code>
			<span className={styles["space"]} />
			{show === undefined ? null : (
				<span className={styles["running"]}>
					<span className={styles["dot"]} data-state="running" />
					{t("running")}
				</span>
			)}
			{isMissing === true ? <span>{t("notInstalled")}</span> : null}
			{app === undefined ? null : <Key command={commandOf(app)} />}
			{isShell ? <Key command={ROAMS_SHELL} /> : null}
		</>
	);
}

function Key({ command }: { readonly command: ReturnType<typeof commandOf> }): ReactNode {
	const keys = useCommandKeys(command);

	return keys === null ? null : <kbd className={styles["key"]}>{keys}</kbd>;
}

function askedOf(asked: string | undefined, places: readonly PlaceApps[], t: Words): Openable | undefined {
	return asked === SHELL ? { name: t("shell") } : places.flatMap(({ apps }) => apps).find(({ id }) => id === asked);
}

interface Listing {
	readonly here: SessionHere;
	readonly places: readonly PlaceApps[];
	readonly query: string;
	readonly missing: ReadonlySet<string>;
	readonly t: Words;
}

function groupOf({ place, name }: PlaceApps, session: SessionId, t: Words): string {
	if (name === undefined) {
		return t("everywhere");
	}

	return place === session ? t("thisSession") : t("inPlace", name);
}

function itemsOf({ here, places, query, missing, t }: Listing): readonly Item[] {
	const { rows, works, session } = here;
	const apps = places.flatMap((place) => place.apps);
	const typed = query.trim();

	const running = rows.flatMap((row): Item[] => {
		if (row.run.kind === "ended") {
			return [];
		}

		const app = apps.find(({ name }) => name === row.name);
		const isElsewhere = row.location.folder !== works?.folder || row.location.machine !== works.machine;
		const command = app?.command ?? "";
		const folder = row.location.folder.split("/").at(-1) ?? "";
		const name = nameOf(row, t);

		return [
			{
				key: row.terminal,
				group: t("runningHere"),
				name,
				hint: isElsewhere ? [command, folder].filter((part) => part !== "").join(" · ") : command,
				opens: app ?? { name: t("shell") },
				shows: app?.shows ?? "window",
				show: (shows) => {
					showTerminal(session, row.terminal, shows);
				},
				...(app !== undefined && !isElsewhere && { app }),
			},
		];
	});

	const saved = places.flatMap((place) =>
		place.apps
			.filter(({ name, repo }) => repo !== undefined || runningAt(rows, name, works) === undefined)
			.map(
				(app): Item => ({
					key: app.id,
					group: groupOf(place, session, t),
					name: app.name,
					hint: app.command,
					opens: app,
					shows: app.shows,
					app,
					isMissing: missing.has(programOf(app.command) ?? ""),
				}),
			),
	);

	const shell: Item = {
		key: SHELL,
		group: t("everywhere"),
		name: t("shell"),
		hint: t("newTerminal"),
		opens: { name: t("shell") },
		shows: "window",
	};

	const all = [...running, ...saved, shell];

	if (typed === "") {
		return all;
	}

	const found = all.filter(({ name, hint }) => `${name} ${hint}`.toLowerCase().includes(typed.toLowerCase()));

	return [
		...found,
		{
			key: "typed",
			group: t("newTerminal"),
			name: t("run", typed),
			hint: "",
			opens: { name: typed.slice(0, 60), command: typed },
			shows: "window",
		},
	];
}

/** The apps' programs that aren't on the machine Pi works on. */
function useMissing({ runner, works }: SessionHere, places: readonly PlaceApps[]): ReadonlySet<string> {
	const looking = useAction();
	const [missing, setMissing] = useState<readonly string[]>([]);
	const programs = [...new Set(places.flatMap(({ apps }) => apps.flatMap(({ command }) => programOf(command) ?? [])))];
	const canLook = runner?.can.configure !== undefined && works !== null;

	const look = useEffectEvent((): void => {
		void looking
			.overlap(async (ctx) => runner?.can.configure?.missing({ programs }, ctx))
			.then((found) => {
				if (found.kind === "done" && found.value !== undefined) {
					setMissing(found.value);
				}
			});
	});

	useEffect(() => {
		if (canLook) {
			look();
		}
	}, [canLook]);

	return new Set(missing);
}
