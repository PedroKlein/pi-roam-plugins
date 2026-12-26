// The gateway's board: a row per alias, a column per provider in the order they are tried, and who answers each alias
// now. Below the phone's width the same cells stand under each alias.

import { Button, IconButton, Table } from "@earendil-works/elanor-react";
import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	AddIcon,
	ErrorLine,
	InputRow,
	KeepIcon,
	RowList,
	RowNote,
	type ThingViewProps,
	useAction,
	useMessages,
	useNarrowViewport,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type DragEvent, type KeyboardEvent, type ReactNode, useEffect, useState } from "react";
import type { GatewayKind, Rest, Setup } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./board.module.css";
import { attempts, queue, restingAt } from "./setup.ts";
import { AddProviderSheet, AliasSheet, FileSheet, ModelSheet, ProviderSheet } from "./sheets.tsx";

export const BOARD_READ = ["setup", "resting", "file"] as const;

type Props = ThingViewProps<typeof GatewayKind, typeof BOARD_READ>;
export type Configure = NonNullable<Props["held"]["can"]["configure"]>;
export type KeepInFile = NonNullable<Props["held"]["can"]["keep"]>;

type Open =
	| { readonly kind: "add" }
	| { readonly kind: "file" }
	| { readonly kind: "provider"; readonly provider: ProviderId }
	| { readonly kind: "alias"; readonly alias: ModelId }
	| { readonly kind: "model"; readonly alias: ModelId; readonly provider: ProviderId };

type Tone = "live" | "resting" | "quiet";

interface State {
	readonly tone: Tone;
	readonly text: string;
}

/** What the page drags a provider's column as. */
const DRAGGED = "application/x-pedroklein-gateway-provider";

const CAUSES = { limit: "becauseLimit", transient: "becauseTransient", hand: "becauseHand" } as const;

export function GatewayBoard({ workspace, thing, held }: Props): ReactNode {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const { setup, resting, file } = held.data;
	const configure = held.can.configure;
	const offered = useSessionModels(workspace, "new");
	const rows = offered.kind === "ready" ? offered.rows.filter(({ provider }) => provider !== thing) : [];
	const now = useNow(resting);
	const rests = restingAt(resting, now);
	const first = queue(setup, rests, now)[0];
	const action = useAction(configure);
	const [open, setOpen] = useState<Open>();

	const nameOf = (provider: ProviderId) => rows.find((row) => row.provider === provider)?.name ?? t("goneProvider");

	const status = () => {
		if (first === undefined) {
			return t("noProviders");
		}

		return rests.length === 0
			? t("everyoneAwake", nameOf(first))
			: t("someResting", rests.map(({ provider }) => nameOf(provider)).join(", "), nameOf(first));
	};

	const providers = setup.providers.map(({ provider }, position) => (
		<ProviderHead
			configure={configure}
			first={provider === first}
			key={provider}
			name={nameOf(provider)}
			onOpen={() => {
				setOpen({ kind: "provider", provider });
			}}
			position={position}
			provider={provider}
			rest={rests.find((rest) => rest.provider === provider)}
			run={action}
			setup={setup}
		/>
	));

	const aliases = setup.aliases.map(({ alias, models }) => {
		const tried = attempts(setup, rests, alias, now).map(({ provider }) => provider);

		return {
			alias,
			cells: setup.providers.map(({ provider, reserve }) => {
				const model = models.find((cell) => cell.provider === provider)?.model;
				const place = tried.indexOf(provider);

				const state = (): State | undefined => {
					if (model === undefined) {
						return undefined;
					}

					if (place === 0) {
						return { tone: "live", text: t("answering") };
					}

					if (rests.some((rest) => rest.provider === provider)) {
						return { tone: "resting", text: t("resting") };
					}

					if (reserve && place === -1) {
						return { tone: "quiet", text: t("onlyPinned") };
					}

					return { tone: "quiet", text: t(place === 1 ? "next" : "ready") };
				};

				return (
					<Cell
						key={provider}
						model={model === undefined ? undefined : modelName(rows, provider, model)}
						name={nameOf(provider)}
						state={state()}
						{...(configure === undefined
							? {}
							: {
									onChoose: () => {
										setOpen({ kind: "model", alias, provider });
									},
								})}
					/>
				);
			}),
		};
	});

	const aliasName = (alias: ModelId) =>
		configure === undefined ? (
			<strong>{alias}</strong>
		) : (
			<button
				className={styles["name"]}
				data-gateway-alias={alias}
				onClick={() => {
					setOpen({ kind: "alias", alias });
				}}
				type="button"
			>
				{alias}
			</button>
		);

	return (
		<div className={styles["board"]} data-gateway-board="">
			<div className={styles["top"]}>
				<p className={styles["status"]}>{status()}</p>
				{configure === undefined ? null : (
					<Button
						hierarchy={first === undefined ? "primary" : "secondary"}
						iconStart={<AddIcon />}
						onClick={() => {
							setOpen({ kind: "add" });
						}}
					>
						{t("addProvider")}
					</Button>
				)}
			</div>
			<RowList>
				<ValueRow
					data={{ "data-gateway-file": "" }}
					label={t("settingsFile")}
					onChoose={
						held.can.keep === undefined
							? undefined
							: () => {
									setOpen({ kind: "file" });
								}
					}
					value={file.path === "" ? t("noFile") : file.path}
				/>
				{file.missing.length === 0 ? null : <RowNote>{t("fileMissing", file.missing.join(", "))}</RowNote>}
			</RowList>
			<ErrorLine text={file.problem === "" ? action.error : t("fileProblem", file.problem)} />
			{narrow ? (
				<>
					<div className={styles["heads"]}>{providers}</div>
					{aliases.map(({ alias, cells }) => (
						<section aria-label={alias} className={styles["alias"]} data-gateway-row={alias} key={alias}>
							{aliasName(alias)}
							{cells}
						</section>
					))}
				</>
			) : null}
			{narrow || setup.providers.length + setup.aliases.length === 0 ? null : (
				<Table.Container>
					<table className={styles["table"]}>
						<thead>
							<tr>
								<th scope="col">{t("alias")}</th>
								{providers.map((head) => (
									<th key={head.key} scope="col">
										{head}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{aliases.map(({ alias, cells }) => (
								<tr data-gateway-row={alias} key={alias}>
									<th scope="row">{aliasName(alias)}</th>
									{cells.map((cell) => (
										<td key={cell.key}>{cell}</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</Table.Container>
			)}
			<AddAlias configure={configure} empty={setup.aliases.length === 0} />
			{open?.kind === "file" && held.can.keep !== undefined ? (
				<FileSheet
					keep={held.can.keep}
					onClose={() => {
						setOpen(undefined);
					}}
					path={file.path}
				/>
			) : null}
			{open === undefined || open.kind === "file" || configure === undefined ? null : (
				<OpenSheet
					configure={configure}
					nameOf={nameOf}
					onClose={() => {
						setOpen(undefined);
					}}
					open={open}
					rows={rows}
					setup={setup}
				/>
			)}
		</div>
	);
}

interface ProviderHeadProps {
	readonly provider: ProviderId;
	readonly name: string;
	readonly position: number;
	readonly first: boolean;
	readonly rest: Rest | undefined;
	readonly setup: Setup;
	readonly configure: Configure | undefined;
	readonly run: ReturnType<typeof useAction>;
	readonly onOpen: () => void;
}

/** A provider: its place, its state and why, and what a person does with it most. */
function ProviderHead(props: ProviderHeadProps) {
	const { provider, name, position, first, rest, setup, configure, run, onOpen } = props;
	const { t } = useMessages(messages);
	const pinned = setup.pinned === provider;
	const reserve = setup.providers[position]?.reserve === true;

	const state = (): State => {
		if (rest !== undefined) {
			return { tone: "resting", text: t("restingUntil", rest.until) };
		}

		if (first) {
			return { tone: "live", text: t(pinned ? "pinnedFirst" : "goesFirst") };
		}

		return { tone: "quiet", text: t(reserve ? "onlyPinned" : "ready") };
	};

	const why = rest === undefined ? undefined : t(CAUSES[rest.cause]);
	const place = `${String(position + 1)}. ${name}`;

	const move = (moved: ProviderId, to: number) => {
		if (configure !== undefined && to >= 0 && to < setup.providers.length) {
			void run.run(async (ctx) => configure.setProvider({ provider: moved, position: to }, ctx));
		}
	};

	const onKeyDown = (event: KeyboardEvent) => {
		const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];

		if (step !== undefined) {
			event.preventDefault();
			move(provider, position + step);
		}
	};

	const accept = (event: DragEvent) => {
		if (event.dataTransfer.types.includes(DRAGGED)) {
			event.preventDefault();
		}
	};

	const drop = (event: DragEvent) => {
		const moved = event.dataTransfer.getData(DRAGGED) as ProviderId;

		if (moved !== "" && moved !== provider) {
			event.preventDefault();
			move(moved, position);
		}
	};

	return (
		<fieldset
			aria-label={name}
			className={styles["head"]}
			data-gateway-provider={name}
			onDragOver={accept}
			onDrop={drop}
		>
			<div className={styles["line"]}>
				{configure === undefined ? (
					<strong className={styles["grow"]}>{place}</strong>
				) : (
					<>
						<IconButton
							aria-label={t("moveName", name)}
							className={styles["grip"]}
							data-gateway-grip={name}
							draggable
							onDragStart={(event) => {
								event.dataTransfer.setData(DRAGGED, provider);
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
						<button className={`${styles["name"] ?? ""} ${styles["grow"] ?? ""}`} onClick={onOpen} type="button">
							{place}
						</button>
						<IconButton
							aria-label={t("pinName", name)}
							aria-pressed={pinned}
							data-gateway-pin={name}
							disabled={run.pending}
							onClick={() =>
								void run.run(async (ctx) => configure.pin({ provider: pinned ? null : provider }, ctx))
							}
							semantic={pinned ? "information" : "neutral"}
						>
							<KeepIcon />
						</IconButton>
					</>
				)}
			</div>
			<Mark state={state()} />
			<p className={styles["why"]}>
				{why}
				{rest === undefined || rest.cause === "hand" ? null : `: ${rest.reason}`}
			</p>
			{configure === undefined ? null : (
				<Button
					className={styles["act"]}
					data-gateway-rest={name}
					density="compact"
					disabled={run.pending}
					hierarchy="tertiary"
					onClick={() =>
						void run.run(async (ctx) =>
							rest === undefined ? configure.rest({ provider }, ctx) : configure.wake({ provider }, ctx),
						)
					}
				>
					{t(rest === undefined ? "restIt" : "wake")}
				</Button>
			)}
		</fieldset>
	);
}

interface CellProps {
	readonly name: string;
	readonly model: string | undefined;
	readonly state: State | undefined;
	readonly onChoose?: () => void;
}

/** What one alias runs on at one provider. */
function Cell({ name, model, state, onChoose }: CellProps) {
	const { t } = useMessages(messages);

	const content = (
		<>
			<span className={styles["cellProvider"]}>{name}</span>
			<span className={styles["model"]}>{model ?? t(onChoose === undefined ? "notChosen" : "chooseModel")}</span>
			{state === undefined ? null : <Mark state={state} />}
		</>
	);

	const look = { className: styles["cell"], "data-gateway-cell": name, "data-tone": state?.tone ?? "none" };

	return onChoose === undefined ? (
		<div {...look}>{content}</div>
	) : (
		<button {...look} onClick={onChoose} type="button">
			{content}
		</button>
	);
}

function Mark({ state }: { readonly state: State }) {
	return (
		<span className={styles["mark"]} data-tone={state.tone}>
			{state.text}
		</span>
	);
}

function AddAlias({ configure, empty }: { readonly configure: Configure | undefined; readonly empty: boolean }) {
	const { t } = useMessages(messages);
	const [typed, setTyped] = useState("");
	const action = useAction(configure);

	if (configure === undefined) {
		return null;
	}

	const add = async () => {
		if ((await action.run(async (ctx) => configure.addAlias({ alias: typed as ModelId }, ctx))).kind === "done") {
			setTyped("");
		}
	};

	return (
		<div className={styles["add"]}>
			<RowList>
				{empty ? <RowNote>{t("aliasHint")}</RowNote> : null}
				<InputRow
					data={{ "data-gateway-add-alias": "" }}
					label={t("addAlias")}
					onChange={setTyped}
					onSubmit={() => {
						if (typed !== "") {
							void add();
						}
					}}
					placeholder={t("aliasPlaceholder")}
					value={typed}
				/>
			</RowList>
			<ErrorLine text={action.error} />
		</div>
	);
}

interface OpenSheetProps {
	readonly open: Exclude<Open, { readonly kind: "file" }>;
	readonly setup: Setup;
	readonly rows: readonly ProviderRows[];
	readonly configure: Configure;
	readonly nameOf: (provider: ProviderId) => string;
	readonly onClose: () => void;
}

function OpenSheet({ open, setup, rows, configure, nameOf, onClose }: OpenSheetProps) {
	const shared = { configure, onClose };

	switch (open.kind) {
		case "add":
			return (
				<AddProviderSheet
					left={rows.filter(({ provider }) => !setup.providers.some((row) => row.provider === provider))}
					{...shared}
				/>
			);
		case "provider":
			return <ProviderSheet name={nameOf(open.provider)} provider={open.provider} setup={setup} {...shared} />;
		case "alias":
			return <AliasSheet alias={open.alias} {...shared} />;
		case "model":
			return (
				<ModelSheet
					alias={open.alias}
					chosen={
						setup.aliases
							.find((row) => row.alias === open.alias)
							?.models.find((cell) => cell.provider === open.provider)?.model
					}
					models={rows.find((row) => row.provider === open.provider)?.models ?? []}
					name={nameOf(open.provider)}
					provider={open.provider}
					{...shared}
				/>
			);
	}
}

function modelName(rows: readonly ProviderRows[], provider: ProviderId, model: ModelId): string {
	return rows.find((row) => row.provider === provider)?.models.find((info) => info.model === model)?.name ?? model;
}

/** The time, taken again when the next rest ends. */
function useNow(resting: readonly Rest[]): number {
	const [now, setNow] = useState(() => Date.now());
	const running = restingAt(resting, now);
	const next = running.length === 0 ? undefined : Math.min(...running.map(({ until }) => until));

	useEffect(() => {
		if (next === undefined) {
			return undefined;
		}

		const timer = setTimeout(
			() => {
				setNow(Date.now());
			},
			Math.min(next - Date.now() + 1, TIMER_MAX_MS),
		);

		return () => {
			clearTimeout(timer);
		};
	}, [next]);

	return now;
}

/** The longest a browser timer runs. */
const TIMER_MAX_MS = 2 ** 31 - 1;
