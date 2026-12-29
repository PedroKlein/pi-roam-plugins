// The settings of one pet: who it is, the models it uses, what it does and when, what it learned and remembers.
import { Button, Checkbox, CopyButton, IconButton } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { CloseIcon, DownloadIcon, ErrorLine, PickRow, RowList, useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import {
	Failed,
	Finished,
	Free,
	type Language,
	type Owned,
	type Post,
	Questions,
	type Quiet,
	type Setup,
	Size,
	type Talks,
	Thinks,
} from "../contract.ts";
import { type MyPets, usePlaceHere, usePlaces } from "./around.ts";
import { HatchBox } from "./hatch-box.tsx";
import { useMemories } from "./memory.ts";
import { MoveButton } from "./move-button.tsx";
import { Personality } from "./personality.tsx";
import type { Pet, Trick } from "./pet.ts";
import styles from "./pets-page.module.css";
import { usePosts } from "./posts.ts";
import { FREE_TIMES, type Options, SIZES, WAYS } from "./settings.tsx";
import { useSetups } from "./setups.ts";
import { Stage } from "./stage.tsx";
import { Tricks } from "./trick-list.tsx";
import { useWords } from "./words.ts";

const EVERYTHING = "";
const UNSET = "";

const TALKS: Options<Talks> = [
	{ value: "silent", label: "waySilent" },
	{ value: "sometimes", label: "waySometimes" },
	{ value: "often", label: "wayOften" },
];

const LANGUAGES: readonly { readonly value: Language; readonly label: string }[] = [
	{ value: "pt", label: "Português" },
	{ value: "en", label: "English" },
	{ value: "es", label: "Español" },
	{ value: "de", label: "Deutsch" },
	{ value: "fr", label: "Français" },
];

const HOMES = {
	box: { over: true, at: undefined },
	home: { over: false, at: undefined },
	corner: { over: false, at: 0 },
} as const satisfies Record<string, Partial<Post>>;

export function PetSettings(props: {
	readonly mine: MyPets;
	readonly owned: Owned;
	readonly isHere: boolean;
	/** Its name, where that isn't on the page already. */
	readonly title: ReactNode;
	readonly close: () => void;
}): ReactNode {
	const { mine, owned, isHere, title, close } = props;
	const { id, pet, place } = owned;
	const t = useWords();
	const places = usePlaces();
	const saving = useAction();
	const setups = useSetups();
	const posts = usePosts();
	const { forgetAll } = useMemories();
	const setup = setups.of(id);
	const [shown, setShown] = useState<{ readonly trick: Trick; readonly time: number }>();
	const [isChanging, setChanging] = useState(false);
	const [isSure, setSure] = useState(false);
	const latest = useRef(owned);

	useEffect(() => {
		latest.current = owned;
	}, [owned]);

	const keep = (change: Partial<Owned>) => {
		const next = { ...latest.current, ...change };
		latest.current = next;
		void saving.overlap(async (ctx) => mine.send.keep(next, ctx));
	};

	const changePet = (change: Partial<Pick<Pet, "name" | "about" | "character" | "nature" | "tricks">>) => {
		keep({ pet: { ...latest.current.pet, ...change } });
	};

	const set = (change: Partial<Setup>) => {
		setups.change([id], (before) => ({ ...before, ...change }));
	};

	const isCompany = isHere && place === null && mine.pets.find((each) => each.place === null)?.id !== id;

	return (
		<div className={styles["page"]} data-pet-settings={pet.name}>
			<div className={styles["about"]}>
				<span className={styles["looks"]}>
					<Stage
						key={shown?.time}
						mood={isHere ? "calm" : "sleep"}
						onEnd={() => {
							setShown(undefined);
						}}
						pet={pet}
						trick={shown?.trick}
					/>
				</span>
				<span className={styles["grow"]}>
					{title}
					<small>{t(isHere ? "isHere" : "putAway")}</small>
				</span>
				<MoveButton isHere={isHere} owned={owned} send={mine.send} />
			</div>
			<ErrorLine text={saving.error} />
			<Personality onChange={changePet} pet={pet} />
			<section>
				<h3>{t("models")}</h3>
				<RowList>
					<ModelRows
						hint={t("playsHint")}
						label={t("plays")}
						model={setup.model}
						onPick={(model) => {
							// A pet's few words need no thinking, unless somebody asks for it.
							const isFirst = setup.model === undefined && model !== undefined;
							set({ model: isFirst ? { ...model, thinking: "off" } : model });
						}}
						place={place}
						usual={t("sessionsModel")}
					/>
					<PickRow
						description={t("languageHint")}
						label={t("language")}
						onPick={(picked) => {
							set({ language: LANGUAGES.find(({ value }) => value === picked)?.value });
						}}
						options={[{ value: UNSET, label: t("languageMine") }, ...LANGUAGES]}
						value={setup.language ?? UNSET}
					/>
					{"sheet" in pet ? null : (
						<ModelRows
							hint={t("drawsHint")}
							label={t("draws")}
							model={setup.artist}
							onPick={(artist) => {
								set({ artist });
							}}
							place={null}
							usual={t("placesModel")}
						/>
					)}
				</RowList>
			</section>
			<section>
				<h3>{t("whatItDoes")}</h3>
				<RowList>
					<PickRow
						description={isCompany ? t("company") : undefined}
						label={t("lookingAfter")}
						onPick={(picked) => {
							keep({ place: places.find((each) => each.place === picked)?.place ?? null });
						}}
						options={[
							{ value: EVERYTHING, label: t(mine.pets.length === 1 ? "everything" : "everythingElse") },
							...places.map((each) => ({ value: each.place, label: each.name })),
						]}
						value={place ?? EVERYTHING}
					/>
					<Behaving onChange={set} setup={setup} />
					<PickRow
						description={t("livesAtHint")}
						label={t("livesAt")}
						onPick={(home) => {
							posts.change([id], (before) => ({ ...before, ...HOMES[home] }));
						}}
						options={[
							{ value: "box", label: t("atBox") },
							{ value: "home", label: t("atHome") },
							{ value: "corner", label: t("atCorner") },
						]}
						value={homeOf(posts.of(id))}
					/>
				</RowList>
			</section>
			<QuietHours
				onChange={(quiet) => {
					set({ quiet, awakeUntil: undefined });
				}}
				quiet={setup.quiet}
			/>
			<Tricks
				onChange={(tricks) => {
					changePet({ tricks });
				}}
				onTry={(trick) => {
					setShown({ trick, time: Date.now() });
				}}
				tricks={pet.tricks ?? []}
			/>
			<Memory of={owned} />
			<div className={styles["foot"]}>
				{"sheet" in pet ? null : (
					<Button
						aria-expanded={isChanging}
						density="compact"
						hierarchy="secondary"
						onClick={() => {
							setChanging(!isChanging);
						}}
					>
						{t("changeIt")}
					</Button>
				)}
				<CopyButton aria-label={t("copy", pet.name)} copiedLabel={t("copied")} value={() => JSON.stringify(pet)} />
				<IconButton
					aria-label={t("download", pet.name)}
					hierarchy="tertiary"
					onClick={() => {
						download(pet);
					}}
				>
					<DownloadIcon />
				</IconButton>
				<span className={styles["grow"]} />
				<Button
					data-pet-let-go=""
					semantic="negative"
					density="compact"
					hierarchy="tertiary"
					onBlur={() => {
						setSure(false);
					}}
					onClick={() => {
						if (!isSure) {
							setSure(true);

							return;
						}

						void saving.overlap(async (ctx) => {
							await mine.send.letGo({ id }, ctx);
							forgetAll(id);
							posts.forget(id);
							setups.forget(id);
						});
					}}
				>
					{isSure ? t("letGoSurely", pet.name) : t("letGo")}
				</Button>
			</div>
			{isChanging ? <HatchBox close={close} model={setup.artist} pet={pet} /> : null}
		</div>
	);
}

/** What holds for all pets, unless something else is chosen for this one. */
function Behaving(props: { readonly setup: Setup; readonly onChange: (change: Partial<Setup>) => void }): ReactNode {
	const { setup, onChange } = props;
	const t = useWords();
	const [questions] = usePreference(Questions);
	const [finished] = usePreference(Finished);
	const [failed] = usePreference(Failed);
	const [free] = usePreference(Free);
	const [size] = usePreference(Size);
	const [thinks] = usePreference(Thinks);

	return (
		<>
			<OwnRow
				label={t("questions")}
				onPick={(way) => {
					onChange({ questions: way });
				}}
				options={WAYS}
				own={setup.questions}
				usual={questions}
			/>
			<OwnRow
				label={t("finished")}
				onPick={(way) => {
					onChange({ finished: way });
				}}
				options={WAYS}
				own={setup.finished}
				usual={finished}
			/>
			<OwnRow
				label={t("failed")}
				onPick={(way) => {
					onChange({ failed: way });
				}}
				options={WAYS}
				own={setup.failed}
				usual={failed}
			/>
			<OwnRow
				label={t("free")}
				onPick={(way) => {
					onChange({ free: way });
				}}
				options={FREE_TIMES}
				own={setup.free}
				usual={free}
			/>
			<OwnRow
				hint={t("talksHint")}
				label={t("talks")}
				onPick={(talks) => {
					onChange({ talks });
				}}
				options={TALKS}
				own={setup.talks}
				usual={thinks ? "sometimes" : undefined}
			/>
			<OwnRow
				label={t("size")}
				onPick={(way) => {
					onChange({ size: way });
				}}
				options={SIZES}
				own={setup.size}
				usual={size}
			/>
		</>
	);
}

function OwnRow<T extends string>(props: {
	readonly label: string;
	readonly hint?: string;
	readonly options: Options<T>;
	readonly own: T | undefined;
	/** What all pets do; only their own lines without, for how much they talk. */
	readonly usual: T | undefined;
	readonly onPick: (own: T | undefined) => void;
}): ReactNode {
	const { label, hint, options, own, usual, onPick } = props;
	const t = useWords();
	const all = t(options.find(({ value }) => value === usual)?.label ?? "wayOwnLines");

	return (
		<PickRow
			description={hint}
			label={label}
			onPick={(picked) => {
				onPick(options.find(({ value }) => value === picked)?.value);
			}}
			options={[
				{ value: UNSET, label: t("asAll", all) },
				...options.map((option) => ({ value: option.value, label: t(option.label) })),
			]}
			value={own ?? UNSET}
		/>
	);
}

function ModelRows(props: {
	readonly label: string;
	readonly hint: string;
	/** What it uses when none is chosen. */
	readonly usual: string;
	/** Whose models it can use; those of the page's place without. */
	readonly place: WorkspaceId | null;
	readonly model: ModelChoice | undefined;
	readonly onPick: (model: ModelChoice | undefined) => void;
}): ReactNode {
	const { label, hint, usual, place, model, onPick } = props;
	const t = useWords();
	const here = usePlaceHere();
	const [isChoosing, setChoosing] = useState(false);
	const isOwn = model !== undefined || isChoosing;
	const offered = useSessionModels(isOwn ? (place ?? here) : undefined, "new");

	return (
		<>
			<PickRow
				description={hint}
				label={label}
				onPick={(picked) => {
					setChoosing(picked === "own");

					if (picked !== "own") {
						onPick(undefined);
					}
				}}
				options={[
					{ value: UNSET, label: usual },
					{ value: "own", label: t("ownModel") },
				]}
				value={isOwn ? "own" : UNSET}
			/>
			{isOwn ? (
				<ModelPicker
					models={offered.kind === "ready" ? offered.rows : undefined}
					onChange={onPick}
					value={model ?? null}
					variant="rows"
				/>
			) : null}
			{offered.kind === "failed" ? <ErrorLine text={offered.error} /> : null}
			{isOwn && offered.kind === "unavailable" ? <ErrorLine text={offered.why} /> : null}
		</>
	);
}

function QuietHours(props: {
	readonly quiet: Quiet | undefined;
	readonly onChange: (quiet: Quiet | undefined) => void;
}): ReactNode {
	const { quiet = { weekends: false }, onChange } = props;
	const t = useWords();
	const id = useId();

	const change = (more: Partial<Quiet>) => {
		const next = { ...quiet, ...more };
		onChange(next.from === undefined && next.to === undefined && !next.weekends ? undefined : next);
	};

	const time = (which: "from" | "to") => (
		<label className={styles["field"]}>
			<span>{t(which)}</span>
			<input
				className={styles["clock"]}
				data-pet-quiet={which}
				onChange={({ currentTarget }) => {
					change({ [which]: minutesOf(currentTarget.value) });
				}}
				type="time"
				value={clockOf(quiet[which])}
			/>
		</label>
	);

	return (
		<section>
			<h3>{t("quietHours")}</h3>
			<small>{t("quietHint")}</small>
			<div className={styles["times"]}>
				{time("from")}
				{time("to")}
				<label className={styles["check"]} htmlFor={id}>
					<Checkbox.Root
						checked={quiet.weekends}
						id={id}
						onCheckedChange={(weekends) => {
							change({ weekends });
						}}
					>
						<Checkbox.Indicator />
					</Checkbox.Root>
					{t("weekends")}
				</label>
			</div>
		</section>
	);
}

function Memory({ of: { id, pet } }: { readonly of: Owned }): ReactNode {
	const t = useWords();
	const { notesOf, forget } = useMemories();
	const notes = notesOf(id);

	return notes.length === 0 ? null : (
		<section>
			<h3>{t("memory")}</h3>
			<details className={styles["memory"]} data-pet-memory="">
				<summary>{t("remembers", pet.name, notes.length)}</summary>
				<ul>
					{notes.map(({ text, at }, place) => (
						<li key={`${String(at)} ${text}`}>
							<span className={styles["grow"]}>{text}</span>
							<IconButton
								aria-label={t("forgetThis", text)}
								hierarchy="tertiary"
								onClick={() => {
									forget(id, (one) => one === place);
								}}
							>
								<CloseIcon />
							</IconButton>
						</li>
					))}
				</ul>
			</details>
		</section>
	);
}

function homeOf({ over, at }: Post): keyof typeof HOMES {
	if (over) {
		return "box";
	}

	return at === 0 ? "corner" : "home";
}

function minutesOf(clock: string): number | undefined {
	const [hours, minutes] = clock.split(":").map(Number);

	return hours === undefined || minutes === undefined ? undefined : hours * 60 + minutes;
}

function clockOf(minutes: number | undefined): string {
	return minutes === undefined
		? ""
		: [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, "0")).join(":");
}

function download(pet: Pet): void {
	const url = URL.createObjectURL(new Blob([JSON.stringify(pet, undefined, "\t")], { type: "application/json" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = `${pet.name.toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-")}.pet.json`;
	link.click();
	URL.revokeObjectURL(url);
}
