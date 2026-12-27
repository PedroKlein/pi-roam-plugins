// The search providers in the order they are tried. Each row opens to that provider's own settings.
import { Button, Checkbox, IconButton, Input } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ChevronRightIcon, ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type DragEvent, type KeyboardEvent, type ReactNode, useId, useState } from "react";
import type { Settings, Tried } from "../contract.ts";
import { messages } from "../messages.ts";
import { KeyForm } from "./forms.tsx";
import { COUNTRIES, LANGUAGES } from "./places.ts";
import { needsKey, PROVIDER_IDS, PROVIDER_NAMES, type Provider, type ProviderId } from "./providers.ts";
import styles from "./web.module.css";

/** What the page drags a provider as. */
const DRAGGED = "application/x-pedroklein-web-provider";

/** Changes the list; each is written at once. */
export interface ListEditing {
	readonly add: (provider: ProviderId) => void;
	readonly set: (provider: Provider) => void;
	readonly move: (provider: ProviderId, to: number) => void;
	readonly remove: (provider: ProviderId) => void;
}

/** The keys of a Web that is made already. */
export interface Keys {
	readonly saved: readonly ProviderId[];
	readonly save: (provider: ProviderId, key: string, ctx: Context) => Promise<unknown>;
	readonly attempt: (provider: ProviderId, ctx: Context) => Promise<Tried>;
}

interface ListProps {
	readonly providers: Settings["providers"];
	/** None: only shown. */
	readonly editing: ListEditing | undefined;
	readonly keys: Keys | undefined;
}

export function ProviderList({ providers, editing, keys }: ListProps): ReactNode {
	const { t } = useMessages(messages);
	const [adding, setAdding] = useState(false);
	const [open, setOpen] = useState<ProviderId>();
	const unused = PROVIDER_IDS.filter((id) => !providers.some(({ use }) => use === id));

	return (
		<section data-web-providers="">
			<div className={styles["head"]}>
				<h2>{t("providers")}</h2>
				{editing === undefined ? null : (
					<Button
						aria-expanded={adding}
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							setAdding(!adding);
						}}
					>
						{t(adding ? "close" : "addProvider")}
					</Button>
				)}
			</div>
			<p className={styles["hint"]}>{t("providersHint")}</p>
			{adding && editing !== undefined ? (
				<div className={styles["unused"]} data-web-unused="">
					{unused.length === 0 ? <p>{t("allAdded")}</p> : null}
					{unused.map((id) => (
						<div className={styles["offer"]} key={id}>
							<Named provider={id} warning={limitOf(id) === undefined ? undefined : t("limitSearxng")} />
							<Button
								aria-label={t("addName", PROVIDER_NAMES[id])}
								hierarchy="secondary"
								onClick={() => {
									editing.add(id);
									setAdding(false);
									setOpen(id);
								}}
							>
								{t("add")}
							</Button>
						</div>
					))}
				</div>
			) : null}
			{providers.length === 0 ? (
				<p className={styles["none"]}>{t("noProviders")}</p>
			) : (
				<ol className={styles["list"]}>
					{providers.map((provider, at) => (
						<ProviderRow
							at={at}
							editing={editing}
							key={provider.use}
							keys={keys}
							onToggle={() => {
								setOpen(open === provider.use ? undefined : provider.use);
							}}
							open={open === provider.use}
							provider={provider}
						/>
					))}
				</ol>
			)}
		</section>
	);
}

const limitOf = (provider: ProviderId): "limitSearxng" | undefined =>
	provider === "searxng" ? "limitSearxng" : undefined;

const COSTS = { brave: "costBrave", exa: "costExaFrom", searxng: "costSearxng" } as const satisfies Record<
	ProviderId,
	string
>;

function Named({
	provider,
	warning,
}: {
	readonly provider: ProviderId;
	readonly warning: string | undefined;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<span className={styles["grow"]}>
			<span className={`${styles["line"] ?? ""} ${styles["strong"] ?? ""}`}>{PROVIDER_NAMES[provider]}</span>
			<span className={`${styles["line"] ?? ""} ${styles["quiet"] ?? ""}`}>{t(COSTS[provider])}</span>
			{warning === undefined ? null : (
				<span className={`${styles["line"] ?? ""} ${styles["warning"] ?? ""}`}>{warning}</span>
			)}
		</span>
	);
}

interface RowProps extends Omit<ListProps, "providers"> {
	readonly provider: Provider;
	readonly at: number;
	readonly open: boolean;
	readonly onToggle: () => void;
}

function ProviderRow({ provider, at, open, onToggle, editing, keys }: RowProps): ReactNode {
	const { t } = useMessages(messages);
	const details = useId();
	const { use } = provider;
	const name = PROVIDER_NAMES[use];
	const lacksKey = keys !== undefined && needsKey(use) && !keys.saved.includes(use);
	const warning = lacksKey ? "needsKey" : limitOf(use);

	const onKeyDown = (event: KeyboardEvent): void => {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];

		if (step !== undefined) {
			event.preventDefault();
			editing?.move(use, Math.max(0, at + step));
		}
	};

	const accept = (event: DragEvent): void => {
		if (event.dataTransfer.types.includes(DRAGGED)) {
			event.preventDefault();
		}
	};

	return (
		<li
			data-web-provider={use}
			onDragOver={accept}
			onDrop={(event) => {
				accept(event);
				const dragged = PROVIDER_IDS.find((id) => id === event.dataTransfer.getData(DRAGGED));

				if (dragged !== undefined) {
					editing?.move(dragged, at);
				}
			}}
		>
			<div className={styles["row"]}>
				{editing === undefined ? null : (
					<IconButton
						aria-label={t("moveName", name)}
						className={styles["grip"]}
						density="compact"
						draggable
						hierarchy="tertiary"
						onDragStart={(event) => {
							event.dataTransfer.setData(DRAGGED, use);
							event.dataTransfer.effectAllowed = "move";
						}}
						onKeyDown={onKeyDown}
					>
						<svg aria-hidden="true" fill="currentColor" height="16" viewBox="0 0 16 16" width="16">
							{[4, 8, 12].map((y) => (
								<path d={`M5 ${String(y - 1)}h2v2H5zM9 ${String(y - 1)}h2v2H9z`} key={y} />
							))}
						</svg>
					</IconButton>
				)}
				<button
					aria-controls={open ? details : undefined}
					aria-expanded={open}
					className={`${styles["press"] ?? ""} ${styles["tall"] ?? ""}`}
					onClick={onToggle}
					type="button"
				>
					<span className={styles["position"]}>{at + 1}</span>
					<Named provider={use} warning={warning === undefined ? undefined : t(warning)} />
					<span className={styles["chevron"]}>
						<ChevronRightIcon />
					</span>
				</button>
			</div>
			{open ? (
				<div className={styles["config"]} id={details}>
					{keys !== undefined && needsKey(use) ? (
						<KeyRow editable={editing !== undefined} keys={keys} provider={use} />
					) : null}
					<Fields provider={provider} set={editing?.set} />
					<div className={styles["acts"]}>
						{keys === undefined || editing === undefined ? null : <TrySearch keys={keys} provider={provider} />}
						<span className={styles["grow"]} />
						{editing === undefined ? null : (
							<>
								{at === 0 ? null : (
									<Button
										density="compact"
										hierarchy="tertiary"
										onClick={() => {
											editing.move(use, at - 1);
										}}
									>
										{t("moveUp")}
									</Button>
								)}
								<Button
									density="compact"
									hierarchy="tertiary"
									onClick={() => {
										editing.remove(use);
									}}
								>
									{t("remove")}
								</Button>
							</>
						)}
					</div>
				</div>
			) : null}
		</li>
	);
}

function KeyRow({
	provider,
	keys,
	editable,
}: {
	readonly provider: ProviderId;
	readonly keys: Keys;
	readonly editable: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const [changing, setChanging] = useState(false);
	const has = keys.saved.includes(provider);

	const stop = (): void => {
		setChanging(false);
	};

	return (
		<div className={styles["field"]} data-web-key={provider}>
			<span className={styles["label"]}>{t("apiKey")}</span>
			{changing ? (
				<KeyForm
					onCancel={stop}
					onSaved={stop}
					provider={provider}
					save={async (key, ctx) => keys.save(provider, key, ctx)}
				/>
			) : (
				<div className={styles["keyState"]}>
					<span className={styles[has ? "muted" : "warningText"]}>{t(has ? "keySaved" : "keyNone")}</span>
					{editable ? (
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								setChanging(true);
							}}
						>
							{t(has ? "replace" : "addKey")}
						</Button>
					) : null}
				</div>
			)}
		</div>
	);
}

const FAILED = {
	"no-key": "addKeyFirst",
	key: "refusedKey",
	limit: "overLimit",
	"no-json": "gaveNoJson",
	"no-answer": "gaveNoAnswer",
} as const;

function TrySearch({ provider, keys }: { readonly provider: Provider; readonly keys: Keys }): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction();
	const [tried, setTried] = useState<{ readonly with: string; readonly came: Tried }>();
	const name = PROVIDER_NAMES[provider.use];
	const now = `${JSON.stringify(provider)}${String(keys.saved.includes(provider.use))}`;

	const run = async (): Promise<void> => {
		setTried(undefined);
		const result = await action.run(async (ctx) => keys.attempt(provider.use, ctx));

		if (result.kind === "done") {
			setTried({ with: now, came: result.value });
		}
	};

	const came = tried?.with === now ? tried.came : undefined;

	const said = (): string => {
		if (action.pending) {
			return t("trying");
		}

		if (came === undefined) {
			return "";
		}

		if (came.kind === "works") {
			return t("itWorks", came.results, came.ms / 1000);
		}

		return came.why === "no-key" ? t("addKeyFirst") : t(FAILED[came.why], name);
	};

	return (
		<>
			<Button density="compact" hierarchy="tertiary" onClick={() => void run()}>
				{t("trySearch")}
			</Button>
			<output className={styles["quiet"]}>{said()}</output>
			<ErrorLine text={action.error} />
		</>
	);
}

interface FieldsProps {
	readonly provider: Provider;
	readonly set: ((provider: Provider) => void) | undefined;
}

function Fields({ provider, set }: FieldsProps): ReactNode {
	const { t } = useMessages(messages);

	const safe = [
		["off", t("off")],
		["moderate", t("moderate")],
		["strict", t("strict")],
	] as const;

	const disabled = set === undefined;

	switch (provider.use) {
		case "brave":
			return (
				<>
					<Choice
						disabled={disabled}
						label={t("country")}
						onPick={(country) => set?.({ ...provider, country })}
						options={[["ALL", t("any")], ...COUNTRIES]}
						value={provider.country}
					/>
					<Language
						disabled={disabled}
						onPick={(language) => set?.({ ...provider, language })}
						value={provider.language}
					/>
					<Choice
						disabled={disabled}
						label={t("safeSearch")}
						onPick={(safeSearch) => set?.({ ...provider, safeSearch })}
						options={safe}
						value={provider.safeSearch}
					/>
					<Check
						checked={provider.extraSnippets}
						disabled={disabled}
						label={t("extraSnippets")}
						onCheck={(extraSnippets) => set?.({ ...provider, extraSnippets })}
					/>
				</>
			);
		case "exa":
			return (
				<>
					<Choice
						disabled={disabled}
						label={t("searchType")}
						onPick={(type) => set?.({ ...provider, type })}
						options={[
							["auto", t("typeAuto")],
							["lite", t("typeLite")],
							["deep-lite", t("typeDeepLite")],
							["deep", t("typeDeep")],
						]}
						value={provider.type}
					/>
					<Choice
						disabled={disabled}
						label={t("results")}
						onPick={(results) => set?.({ ...provider, results: Number(results) })}
						options={RESULTS.map((count) => [count, count] as const)}
						value={String(provider.results)}
					/>
					<Choice
						disabled={disabled}
						label={t("freshPages")}
						onPick={(freshPages) => set?.({ ...provider, freshPages })}
						options={[
							["when-needed", t("whenNeeded")],
							["always", t("always")],
							["never", t("never")],
						]}
						value={provider.freshPages}
					/>
				</>
			);
		case "searxng":
			return (
				<>
					<Written
						disabled={disabled}
						label={t("address")}
						onWrite={(address) => set?.({ ...provider, address })}
						value={provider.address}
					/>
					<Written
						disabled={disabled}
						label={t("categories")}
						onWrite={(categories) => set?.({ ...provider, categories })}
						value={provider.categories}
					/>
					<Language
						disabled={disabled}
						onPick={(language) => set?.({ ...provider, language })}
						value={provider.language}
					/>
					<Choice
						disabled={disabled}
						label={t("safeSearch")}
						onPick={(safeSearch) => set?.({ ...provider, safeSearch })}
						options={safe}
						value={provider.safeSearch}
					/>
				</>
			);
	}
}

const RESULTS = ["5", "10", "20"];

function Language(props: {
	readonly value: string;
	readonly disabled: boolean;
	readonly onPick: (language: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return <Choice {...props} label={t("language")} options={LANGUAGES} />;
}

interface FieldProps {
	readonly label: string;
	readonly disabled: boolean;
}

/** One of a few values; one that only the file gave stays as it is. */
function Choice<Value extends string>({
	label,
	value,
	options,
	disabled,
	onPick,
}: FieldProps & {
	readonly value: Value;
	readonly options: readonly (readonly [value: Value, label: string])[];
	readonly onPick: (value: Value) => void;
}): ReactNode {
	const all = options.some(([option]) => option === value) ? options : [...options, [value, value] as const];

	return (
		<label className={styles["field"]}>
			<span className={styles["label"]}>{label}</span>
			<select
				className={styles["select"]}
				disabled={disabled}
				onChange={(event) => {
					const picked = all.find(([option]) => option === event.target.value)?.[0];

					if (picked !== undefined) {
						onPick(picked);
					}
				}}
				value={value}
			>
				{all.map(([option, words]) => (
					<option key={option} value={option}>
						{words}
					</option>
				))}
			</select>
		</label>
	);
}

/** Written once the person leaves the field or presses Enter. */
function Written({
	label,
	value,
	disabled,
	onWrite,
}: FieldProps & { readonly value: string; readonly onWrite: (text: string) => void }): ReactNode {
	const field = useId();
	const [draft, setDraft] = useState<string>();

	const write = (): void => {
		const text = draft?.trim() ?? "";
		setDraft(undefined);

		if (text !== "" && text !== value) {
			onWrite(text);
		}
	};

	return (
		<div className={styles["field"]}>
			<label className={styles["label"]} htmlFor={field}>
				{label}
			</label>
			<span className={styles["grow"]}>
				<Input
					disabled={disabled}
					id={field}
					onBlur={write}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							event.preventDefault();
							write();
						}
					}}
					onValueChange={setDraft}
					value={draft ?? value}
				/>
			</span>
		</div>
	);
}

function Check({
	label,
	checked,
	disabled,
	onCheck,
}: FieldProps & { readonly checked: boolean; readonly onCheck: (checked: boolean) => void }): ReactNode {
	return (
		<div className={styles["field"]}>
			<span aria-hidden="true" className={styles["label"]}>
				{label}
			</span>
			<Checkbox.Root
				aria-label={label}
				checked={checked}
				disabled={disabled}
				onCheckedChange={(next) => {
					onCheck(next);
				}}
			>
				<Checkbox.Indicator />
			</Checkbox.Root>
		</div>
	);
}
