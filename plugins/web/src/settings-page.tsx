// A Web in its place's Settings, and the form of Override here.
import { Button, Checkbox } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	DescriptionIcon,
	ErrorLine,
	type MakeProps,
	type ThingSettingsProps,
	useAction,
	useLinks,
	useMakeState,
	useMessages,
	useNames,
	useOverriddenStart,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { type Reading, type Settings, type Usage, WebKind, WebsBelow } from "../contract.ts";
import { messages } from "../messages.ts";
import { FileSheet } from "./file-sheet.tsx";
import { type Keys, type ListEditing, ProviderList } from "./provider-list.tsx";
import { MONTHLY_CREDIT, PROVIDER_NAMES } from "./providers.ts";
import { FIRST, withMoved, withoutProvider, withProvider, withSettings } from "./settings.ts";
import styles from "./web.module.css";

export const SETTINGS_READ = ["settings", "keys", "file", "usage"] as const;

type PageProps = ThingSettingsProps<typeof WebKind, typeof SETTINGS_READ>;

export function WebSettings({ held, thing, workspace, readOnly }: PageProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [showsFile, setShowsFile] = useState(false);
	const { settings, keys: saved, file, usage } = held.data;
	const edit = readOnly ? undefined : held.can.edit;
	const keep = readOnly ? undefined : held.can.keep;

	const run = (call: Parameters<typeof action.run>[0]): void => {
		void action.overlap(call);
	};

	const editing: ListEditing | undefined =
		edit === undefined
			? undefined
			: {
					add: (provider) => {
						run(async (ctx) => edit.addProvider({ provider }, ctx));
					},
					set: (provider) => {
						run(async (ctx) => edit.setProvider({ provider }, ctx));
					},
					move: (provider, to) => {
						run(async (ctx) => edit.moveProvider({ provider, to }, ctx));
					},
					remove: (provider) => {
						run(async (ctx) => edit.removeProvider({ provider }, ctx));
					},
				};

	const keys: Keys = {
		saved,
		save: async (provider, key, ctx) => edit?.setKey({ provider, key }, ctx),
		attempt: async (provider, ctx) =>
			edit === undefined ? { kind: "failed", why: "no-key" } : edit.tryProvider({ provider }, ctx),
	};

	const fileWords = file.path === "" ? t("inRoam") : file.path;

	return (
		<div className={styles["settings"]} data-web-settings="">
			<div className={styles["fileLine"]}>
				{keep === undefined ? (
					<span className={styles["quiet"]}>{file.path}</span>
				) : (
					<Button
						density="compact"
						hierarchy="tertiary"
						iconStart={<DescriptionIcon />}
						onClick={() => {
							setShowsFile(true);
						}}
					>
						{fileWords}
					</Button>
				)}
				{file.problem === "" ? null : <ErrorLine text={t("fileProblem", file.problem)} />}
				{file.unknown.length === 0 ? null : <p className={styles["warning"]}>{t("fileUnknown", file.unknown)}</p>}
			</div>
			<ErrorLine text={action.error} />
			<ProviderList editing={editing} keys={keys} providers={settings.providers} />
			<ReadingPart
				onReading={
					edit === undefined
						? undefined
						: (reading) => {
								run(async (ctx) => edit.setReading({ reading }, ctx));
							}
				}
				reading={settings.reading}
			/>
			<ThisMonth usage={usage} />
			<Below thing={thing} workspace={workspace} />
			{showsFile && keep !== undefined ? (
				<FileSheet
					held={held}
					keepIn={async (path, ctx) => keep.keepIn({ path }, ctx)}
					onClose={() => {
						setShowsFile(false);
					}}
					path={file.path}
					settings={settings}
				/>
			) : null}
		</div>
	);
}

function ReadingPart({
	reading,
	onReading,
}: {
	readonly reading: Reading;
	/** None: only shown. */
	readonly onReading: ((reading: Reading) => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<section>
			<div className={styles["head"]}>
				<h2>{t("reading")}</h2>
			</div>
			<ul className={styles["list"]}>
				<li>
					<ReadingRow
						checked={reading.offerBrowser}
						disabled={onReading === undefined}
						label={t("offerBrowser")}
						onChange={(offerBrowser) => onReading?.({ ...reading, offerBrowser })}
					/>
				</li>
				<li>
					<ReadingRow
						checked={reading.privateAddresses}
						description={t("privateHint")}
						disabled={onReading === undefined}
						label={t("privateAddresses")}
						onChange={(privateAddresses) => onReading?.({ ...reading, privateAddresses })}
					/>
				</li>
			</ul>
		</section>
	);
}

function ReadingRow({
	label,
	description,
	checked,
	disabled,
	onChange,
}: {
	readonly label: string;
	readonly description?: string;
	readonly checked: boolean;
	readonly disabled: boolean;
	readonly onChange: (checked: boolean) => void;
}): ReactNode {
	const id = useId();

	return (
		<div className={styles["setting"]}>
			<label className={styles["grow"]} htmlFor={id}>
				{label}
				{description === undefined ? null : (
					<span className={`${styles["line"] ?? ""} ${styles["quiet"] ?? ""}`}>{description}</span>
				)}
			</label>
			<Checkbox.Root
				checked={checked}
				disabled={disabled}
				id={id}
				onCheckedChange={(next) => {
					onChange(next);
				}}
			>
				<Checkbox.Indicator />
			</Checkbox.Root>
		</div>
	);
}

function ThisMonth({ usage }: { readonly usage: Usage }): ReactNode {
	const { t } = useMessages(messages);
	const month = new Date().toISOString().slice(0, 7);
	const rows = usage.filter((row) => row.month === month).sort((a, b) => b.searches - a.searches);

	return (
		<section data-web-month="">
			<div className={styles["head"]}>
				<h2>{t("thisMonth")}</h2>
			</div>
			<ul className={styles["list"]}>
				{rows.length === 0 ? (
					<li>
						<div className={`${styles["setting"] ?? ""} ${styles["muted"] ?? ""}`}>{t("noSearches")}</div>
					</li>
				) : null}
				{rows.map(({ provider, searches, cost }) => (
					<li key={provider}>
						<div className={styles["setting"]}>
							<span className={styles["grow"]}>{PROVIDER_NAMES[provider]}</span>
							<span className={styles["muted"]}>{t("used", searches, cost, MONTHLY_CREDIT[provider])}</span>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

/** The places below that have a Web of their own. */
function Below({ thing, workspace }: Pick<PageProps, "thing" | "workspace">): ReactNode {
	const { t } = useMessages(messages);
	const webs = useSelection(WebsBelow, { workspace });
	const links = useLinks();
	const rows = webs.kind === "ready" ? webs.rows.filter(({ row }) => row !== thing) : [];
	const { place } = useNames();
	const { workspaces } = useTargetNames({ workspaces: [workspace, ...rows.map(({ parent }) => parent)] });

	const nameOf = (id: PageProps["workspace"]): string => {
		const found = workspaces.get(id);

		return found === undefined ? "" : place(found.kind, found.name);
	};

	if (rows.length === 0) {
		return null;
	}

	return (
		<section data-web-below="">
			<div className={styles["head"]}>
				<h2>{t("below", nameOf(workspace))}</h2>
			</div>
			<ul className={styles["list"]}>
				{rows.map((row) => {
					const { providers = [], file = "" } = (row.summary ?? {}) as Partial<{
						providers: string[];
						file: string;
					}>;

					const used = providers.map((id) => PROVIDER_NAMES[id as keyof typeof PROVIDER_NAMES]);

					return (
						<li key={row.row}>
							<div className={styles["setting"]}>
								<span className={styles["grow"]}>
									<span className={styles["strong"]}>{nameOf(row.parent)}</span>{" "}
									<span className={styles["muted"]}>{t("inOrder", used)}</span>
									{file === "" ? null : (
										<span className={`${styles["line"] ?? ""} ${styles["quiet"] ?? ""}`}>{file}</span>
									)}
								</span>
								<a
									className={styles["link"]}
									href={links.href(
										{ kind: "thing", workspace: row.parent, thing: row.row },
										{ kind: "settings" },
									)}
								>
									{t("open")}
								</a>
							</div>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

type WebMakeProps = MakeProps<{ settings?: Settings }>;

/** The settings of a new Web, starting from the one it replaces here. */
export function WebMake({ overrides, ...props }: WebMakeProps): ReactNode {
	return overrides === undefined ? (
		<MakeForm {...props} start={FIRST} />
	) : (
		<FromOverridden {...props} thing={overrides} />
	);
}

function FromOverridden({ thing, ...props }: WebMakeProps & { readonly thing: ThingId }): ReactNode {
	const { start } = useOverriddenStart(
		WebKind,
		props.workspace,
		thing,
		["settings"],
		({ settings }): Settings => settings,
		FIRST,
	);

	return start === undefined ? null : <MakeForm {...props} start={start} />;
}

function MakeForm({ blocked, onState, start }: WebMakeProps & { readonly start: Settings }): ReactNode {
	const { t } = useMessages(messages);
	const [settings, setSettings] = useState(start);

	useMakeState(onState, () => ({ kind: "ready", input: { settings } }), [settings]);

	const editing: ListEditing = {
		add: (provider) => {
			setSettings(withProvider(settings, provider));
		},
		set: (provider) => {
			setSettings(withSettings(settings, provider));
		},
		move: (provider, to) => {
			setSettings(withMoved(settings, provider, to));
		},
		remove: (provider) => {
			setSettings(withoutProvider(settings, provider));
		},
	};

	return (
		<div className={styles["settings"]}>
			<p className={styles["quiet"]}>{t("startsFrom")}</p>
			<ProviderList editing={blocked ? undefined : editing} keys={undefined} providers={settings.providers} />
			<ReadingPart
				onReading={
					blocked
						? undefined
						: (reading) => {
								setSettings({ ...settings, reading });
							}
				}
				reading={settings.reading}
			/>
		</div>
	);
}
