// A gateway's Settings part: its providers in the order they are tried, each with its state and a sheet of what can be
// done with it; its aliases, each with a sheet picking its model at every provider; then what any model provider shows.

import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	ActionRow,
	AddIcon,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	DeleteIcon,
	ErrorLine,
	InputRow,
	LanIcon,
	NeurologyIcon,
	PickRow,
	RowHeading,
	RowList,
	RowNote,
	RowSheet,
	SwitchRow,
	type ThingSettingsProps,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, PromptCacheSettings, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type ReactNode, useEffect, useState } from "react";
import type { GatewayKind, Resets, Rest, Setup } from "../contract.ts";
import { messages } from "../messages.ts";
import { candidates, restingAt } from "./setup.ts";

export const SETTINGS_READ = ["setup", "resting", "modelsRefreshedAt", "promptCache"] as const;

type Props = ThingSettingsProps<typeof GatewayKind, typeof SETTINGS_READ>;
type Configure = NonNullable<Props["held"]["can"]["configure"]>;
type Action = ReturnType<typeof useAction>;

const RESETS = {
	"after-hour": "afterHour",
	"utc-hour": "utcHour",
	"utc-day": "utcDay",
	"utc-month": "utcMonth",
} as const;

const NO_MODEL = "";

export function GatewaySettings({ workspace, thing, held, readOnly }: Props): ReactNode {
	const { setup, resting, modelsRefreshedAt, promptCache } = held.data;
	const offered = useSessionModels(workspace, "new");
	const rows = offered.kind === "ready" ? offered.rows.filter(({ provider }) => provider !== thing) : [];
	const configure = readOnly ? undefined : held.can.configure;
	const manage = readOnly ? undefined : held.can.manage;
	const refreshing = useAction(manage);
	const refresh = manage?.refreshModels;

	return (
		<div data-gateway-settings="">
			<Providers configure={configure} resting={resting} rows={rows} setup={setup} />
			<Aliases configure={configure} rows={rows} setup={setup} />
			<RowList>
				<ModelsRefreshedRow
					refreshedAt={modelsRefreshedAt}
					{...(refresh === undefined
						? {}
						: {
								refresh: {
									run: () => void refreshing.run(async (ctx) => refresh({}, ctx)),
									pending: refreshing.pending,
								},
							})}
				/>
			</RowList>
			<ErrorLine text={refreshing.error} />
			<PromptCacheSettings promptCache={promptCache} provider={thing} set={manage?.setPromptCache} />
		</div>
	);
}

interface PartProps {
	readonly setup: Setup;
	readonly rows: readonly ProviderRows[];
	readonly configure: Configure | undefined;
}

function Providers({ setup, rows, configure, resting }: PartProps & { readonly resting: readonly Rest[] }) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState<ProviderId>();
	const [adding, setAdding] = useState(false);
	const action = useAction(configure);
	const rests = useRests(resting);
	const nameOf = useProviderName(rows);
	const left = rows.filter(({ provider }) => !setup.providers.some((row) => row.provider === provider));

	const stateOf = ({ provider, reserve }: Setup["providers"][number]) => {
		const lines: string[] = [];
		const rest = rests.find((row) => row.provider === provider);

		if (setup.pinned === provider) {
			lines.push(t("pinnedLine"));
		} else if (reserve) {
			lines.push(t("reserveLine"));
		}

		if (rest !== undefined) {
			lines.push(t("restingLine", rest.until, rest.reason));
		}

		return lines.length === 0 ? undefined : lines.join(". ");
	};

	return (
		<>
			<RowHeading>{t("providers")}</RowHeading>
			<RowList data={{ "data-gateway-providers": "" }}>
				{setup.providers.length === 0 ? <RowNote>{t("noProviders")}</RowNote> : null}
				{setup.providers.map((row) => (
					<ValueRow
						data={{ "data-gateway-provider": nameOf(row.provider) }}
						description={stateOf(row)}
						key={row.provider}
						label={nameOf(row.provider)}
						{...(configure === undefined
							? {}
							: {
									onChoose: () => {
										setOpen(row.provider);
									},
								})}
					/>
				))}
				{configure === undefined ? null : (
					<ActionRow
						Icon={AddIcon}
						label={t("addProvider")}
						onChoose={() => {
							setAdding(true);
						}}
					/>
				)}
			</RowList>
			<ErrorLine text={action.error} />
			{open === undefined || configure === undefined ? null : (
				<ProviderSheet
					configure={configure}
					name={nameOf(open)}
					onClose={() => {
						setOpen(undefined);
					}}
					provider={open}
					resting={rests.some(({ provider }) => provider === open)}
					setup={setup}
				/>
			)}
			{!adding || configure === undefined ? null : (
				<RowSheet
					Icon={LanIcon}
					line={null}
					onClose={() => {
						setAdding(false);
					}}
					title={t("addProvider")}
				>
					{({ close }) => (
						<RowList>
							{left.length === 0 ? <RowNote>{t("allAdded")}</RowNote> : null}
							{left.map(({ provider, name }) => (
								<ActionRow
									key={provider}
									label={name}
									onChoose={() => {
										void action.run(async (ctx) => configure.addProvider({ provider }, ctx).then(close));
									}}
									plain
								/>
							))}
						</RowList>
					)}
				</RowSheet>
			)}
		</>
	);
}

interface ProviderSheetProps {
	readonly provider: ProviderId;
	readonly name: string;
	readonly setup: Setup;
	readonly resting: boolean;
	readonly configure: Configure;
	readonly onClose: () => void;
}

function ProviderSheet({ provider, name, setup, resting, configure, onClose }: ProviderSheetProps) {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const position = setup.providers.findIndex((row) => row.provider === provider);
	const row = setup.providers[position];

	return (
		<RowSheet Icon={LanIcon} line={null} onClose={onClose} title={name}>
			{({ close }) =>
				row === undefined ? null : (
					<>
						<RowList>
							<SwitchRow
								checked={setup.pinned === provider}
								description={t("pinHint")}
								disabled={action.pending}
								label={t("pin")}
								onChange={(pinned) =>
									void action.run(async (ctx) => configure.pin({ provider: pinned ? provider : null }, ctx))
								}
							/>
							<SwitchRow
								checked={row.reserve}
								description={t("reserveHint")}
								disabled={action.pending}
								label={t("reserve")}
								onChange={(reserve) =>
									void action.run(async (ctx) => configure.setProvider({ provider, reserve }, ctx))
								}
							/>
							<PickRow
								label={t("resets")}
								onPick={(resets) =>
									void action.run(async (ctx) => configure.setProvider({ provider, resets }, ctx))
								}
								options={(Object.keys(RESETS) as Resets[]).map((value) => ({ value, label: t(RESETS[value]) }))}
								value={row.resets}
							/>
							<ActionRow
								disabled={action.pending || position === 0}
								Icon={ArrowUpwardIcon}
								label={t("moveUp")}
								onChoose={() => void moveTo(action, configure, provider, position - 1)}
								plain
							/>
							<ActionRow
								disabled={action.pending || position === setup.providers.length - 1}
								Icon={ArrowDownwardIcon}
								label={t("moveDown")}
								onChoose={() => void moveTo(action, configure, provider, position + 1)}
								plain
							/>
							<ActionRow
								disabled={action.pending}
								label={t(resting ? "wake" : "restNow")}
								onChoose={() =>
									void action.run(async (ctx) =>
										resting ? configure.wake({ provider }, ctx) : configure.rest({ provider }, ctx),
									)
								}
							/>
							<ActionRow
								danger
								disabled={action.pending}
								Icon={DeleteIcon}
								label={t("removeProvider")}
								onChoose={() => {
									void action.run(async (ctx) => configure.removeProvider({ provider }, ctx).then(close));
								}}
							/>
						</RowList>
						<ErrorLine text={action.error} />
					</>
				)
			}
		</RowSheet>
	);
}

async function moveTo(action: Action, configure: Configure, provider: ProviderId, position: number): Promise<void> {
	await action.run(async (ctx) => configure.setProvider({ provider, position }, ctx));
}

function Aliases({ setup, rows, configure }: PartProps) {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState<ModelId>();
	const [typed, setTyped] = useState("");
	const action = useAction(configure);
	const modelName = useModelName(rows);

	const add = async (alias: ModelId) => {
		const added = await action.run(async (ctx) => configure?.addAlias({ alias }, ctx));

		if (added.kind === "done") {
			setTyped("");
			setOpen(alias);
		}
	};

	return (
		<>
			<RowHeading>{t("aliases")}</RowHeading>
			<RowNote>{t("aliasHint")}</RowNote>
			<RowList data={{ "data-gateway-aliases": "" }}>
				{setup.aliases.map(({ alias }) => {
					const names = candidates(setup, alias).map(({ provider, model }) => modelName(provider, model));

					return (
						<ValueRow
							data={{ "data-gateway-alias": alias }}
							description={names.length === 0 ? t("noModels") : names.join(" → ")}
							key={alias}
							label={alias}
							{...(configure === undefined
								? {}
								: {
										onChoose: () => {
											setOpen(alias);
										},
									})}
						/>
					);
				})}
				{configure === undefined ? null : (
					<InputRow
						data={{ "data-gateway-add-alias": "" }}
						label={t("addAlias")}
						onChange={setTyped}
						onSubmit={() => {
							if (typed !== "") {
								void add(typed as ModelId);
							}
						}}
						placeholder={t("aliasPlaceholder")}
						value={typed}
					/>
				)}
			</RowList>
			<ErrorLine text={action.error} />
			{open === undefined || configure === undefined ? null : (
				<AliasSheet
					alias={open}
					configure={configure}
					onClose={() => {
						setOpen(undefined);
					}}
					rows={rows}
					setup={setup}
				/>
			)}
		</>
	);
}

interface AliasSheetProps extends PartProps {
	readonly alias: ModelId;
	readonly configure: Configure;
	readonly onClose: () => void;
}

function AliasSheet({ alias, setup, rows, configure, onClose }: AliasSheetProps) {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const nameOf = useProviderName(rows);
	const models = setup.aliases.find((row) => row.alias === alias)?.models ?? [];

	return (
		<RowSheet Icon={NeurologyIcon} line={null} onClose={onClose} title={alias}>
			{({ close }) => (
				<>
					<RowList>
						{setup.providers.length === 0 ? <RowNote>{t("noProviders")}</RowNote> : null}
						{setup.providers.map(({ provider }) => {
							const chosen: string = models.find((cell) => cell.provider === provider)?.model ?? NO_MODEL;
							const offered = rows.find((row) => row.provider === provider)?.models ?? [];

							return (
								<PickRow
									data={{ "data-gateway-model": nameOf(provider) }}
									key={provider}
									label={nameOf(provider)}
									onPick={(model) =>
										void action.run(async (ctx) =>
											configure.setModel(
												{ alias, provider, model: model === NO_MODEL ? null : (model as ModelId) },
												ctx,
											),
										)
									}
									options={[
										{ value: NO_MODEL, label: t("noModel") },
										...offered.map(({ model, name }) => ({ value: model, label: name })),
									]}
									placeholder={chosen}
									value={chosen}
								/>
							);
						})}
						<ActionRow
							danger
							disabled={action.pending}
							Icon={DeleteIcon}
							label={t("removeAlias")}
							onChoose={() => {
								void action.run(async (ctx) => configure.removeAlias({ alias }, ctx).then(close));
							}}
						/>
					</RowList>
					<ErrorLine text={action.error} />
				</>
			)}
		</RowSheet>
	);
}

/** The rests still running, drawn again when the next one ends. */
function useRests(resting: readonly Rest[]): readonly Rest[] {
	const [now, setNow] = useState(() => Date.now());
	const rests = restingAt(resting, now);
	const next = rests.length === 0 ? undefined : Math.min(...rests.map(({ until }) => until));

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

	return rests;
}

/** The longest a browser timer runs. */
const TIMER_MAX_MS = 2 ** 31 - 1;

function useProviderName(rows: readonly ProviderRows[]): (provider: ProviderId) => string {
	const { t } = useMessages(messages);

	return (provider) => rows.find((row) => row.provider === provider)?.name ?? t("goneProvider");
}

function useModelName(rows: readonly ProviderRows[]): (provider: ProviderId, model: ModelId) => string {
	return (provider, model) =>
		rows.find((row) => row.provider === provider)?.models.find((info) => info.model === model)?.name ?? model;
}
