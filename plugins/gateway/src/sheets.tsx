// The page's sheets: what can be done with a provider or an alias, adding a provider, and picking an alias's model.
import { Search } from "@earendil-works/elanor-react";
import { checkValue } from "@earendil-works/pi-roam/v1";
import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	ActionRow,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	DeleteIcon,
	ErrorLine,
	InputRow,
	LanIcon,
	NeurologyIcon,
	PickRow,
	RowList,
	RowNote,
	RowSheet,
	SwitchRow,
	useAction,
	useMessages,
	ValueRow,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { Alias, type Resets, type Setup } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Names } from "./list.tsx";
import type { Configure } from "./page.tsx";

const RESETS = {
	"after-hour": "afterHour",
	"utc-hour": "utcHour",
	"utc-day": "utcDay",
	"utc-month": "utcMonth",
} as const;

interface SheetProps {
	readonly configure: Configure;
	readonly onClose: () => void;
}

/** The sheet that is open, and what it is about. */
export type Open =
	| { readonly kind: "add-alias" | "add-provider" }
	| { readonly kind: "provider"; readonly provider: ProviderId }
	| { readonly kind: "alias"; readonly alias: ModelId }
	| { readonly kind: "model"; readonly alias: ModelId; readonly provider?: ProviderId };

interface OpenSheetProps extends SheetProps {
	readonly open: Open;
	readonly setup: Setup;
	readonly rows: readonly ProviderRows[];
	readonly names: Names;
}

export function OpenSheet({ open, setup, rows, names, ...shared }: OpenSheetProps): ReactNode {
	switch (open.kind) {
		case "add-alias":
			return <AddAliasSheet {...shared} />;
		case "add-provider":
			return (
				<AddProviderSheet
					left={rows.filter(({ provider }) => !setup.providers.some((row) => row.provider === provider))}
					{...shared}
				/>
			);
		case "provider":
			return (
				<ProviderSheet name={names.provider(open.provider)} provider={open.provider} setup={setup} {...shared} />
			);
		case "alias":
			return <AliasSheet alias={open.alias} {...shared} />;
		case "model":
			return (
				<ModelSheet alias={open.alias} names={names} rows={rows} setup={setup} start={open.provider} {...shared} />
			);
	}
}

function AddAliasSheet({ configure, onClose }: SheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const [typed, setTyped] = useState("");
	const fits = checkValue(Alias, typed) === undefined;

	return (
		<RowSheet Icon={NeurologyIcon} line={null} onClose={onClose} title={t("addAlias")}>
			{({ close }) => {
				const add = () => {
					if (fits) {
						void action.run(async (ctx) => configure.addAlias({ alias: typed as ModelId }, ctx).then(close));
					}
				};

				return (
					<>
						<RowList>
							<RowNote>{t("aliasHint")}</RowNote>
							<InputRow
								data={{ "data-gateway-add-alias": "" }}
								label={t("aliasName")}
								onChange={setTyped}
								onSubmit={add}
								placeholder={t("aliasPlaceholder")}
								value={typed}
							/>
							<RowNote>{t("aliasRule")}</RowNote>
							<ActionRow disabled={action.pending || !fits} label={t("addAlias")} onChoose={add} plain />
						</RowList>
						<ErrorLine text={action.error} />
					</>
				);
			}}
		</RowSheet>
	);
}

interface AddProviderProps extends SheetProps {
	readonly left: readonly ProviderRows[];
}

function AddProviderSheet({ left, configure, onClose }: AddProviderProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);

	return (
		<RowSheet Icon={LanIcon} line={null} onClose={onClose} title={t("addProvider")}>
			{({ close }) => (
				<>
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
					<ErrorLine text={action.error} />
				</>
			)}
		</RowSheet>
	);
}

interface ProviderSheetProps extends SheetProps {
	readonly provider: ProviderId;
	readonly name: string;
	readonly setup: Setup;
}

function ProviderSheet({ provider, name, setup, configure, onClose }: ProviderSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const position = setup.providers.findIndex((row) => row.provider === provider);
	const row = setup.providers[position];

	const change = (fields: Omit<Parameters<Configure["setProvider"]>[0], "provider">) => {
		void action.run(async (ctx) => configure.setProvider({ provider, ...fields }, ctx));
	};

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
								onChange={(reserve) => {
									change({ reserve });
								}}
							/>
							<PickRow
								label={t("resets")}
								onPick={(resets) => {
									change({ resets });
								}}
								options={(Object.keys(RESETS) as Resets[]).map((value) => ({ value, label: t(RESETS[value]) }))}
								value={row.resets}
							/>
							<ActionRow
								disabled={action.pending || position === 0}
								Icon={ArrowUpwardIcon}
								label={t("moveUp")}
								onChoose={() => {
									change({ position: position - 1 });
								}}
								plain
							/>
							<ActionRow
								disabled={action.pending || position === setup.providers.length - 1}
								Icon={ArrowDownwardIcon}
								label={t("moveDown")}
								onChoose={() => {
									change({ position: position + 1 });
								}}
								plain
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

interface AliasSheetProps extends SheetProps {
	readonly alias: ModelId;
}

function AliasSheet({ alias, configure, onClose }: AliasSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);

	return (
		<RowSheet Icon={NeurologyIcon} line={null} onClose={onClose} title={alias}>
			{({ close }) => (
				<>
					<RowList>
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

interface ModelSheetProps extends SheetProps {
	readonly alias: ModelId;
	readonly start: ProviderId | undefined;
	readonly setup: Setup;
	readonly rows: readonly ProviderRows[];
	readonly names: Names;
}

/** An alias's model at a provider. With no provider to start at, it is picked first. */
function ModelSheet({ alias, start, setup, rows, names, configure, onClose }: ModelSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const [provider, setProvider] = useState(start);
	const chosen = setup.aliases.find((row) => row.alias === alias)?.models ?? [];
	const title = provider === undefined ? alias : t("modelAt", alias, names.provider(provider));

	return (
		<RowSheet Icon={NeurologyIcon} line={null} onClose={onClose} title={title}>
			{({ close }) =>
				provider === undefined ? (
					<RowList>
						{setup.providers
							.filter((row) => !chosen.some((cell) => cell.provider === row.provider))
							.map((row) => (
								<ActionRow
									data={{ "data-gateway-choice": names.provider(row.provider) }}
									key={row.provider}
									label={names.provider(row.provider)}
									onChoose={() => {
										setProvider(row.provider);
									}}
									plain
								/>
							))}
					</RowList>
				) : (
					<ModelRows
						alias={alias}
						chosen={chosen.find((cell) => cell.provider === provider)?.model}
						close={close}
						configure={configure}
						models={rows.find((row) => row.provider === provider)?.models ?? []}
						provider={provider}
					/>
				)
			}
		</RowSheet>
	);
}

interface ModelRowsProps {
	readonly alias: ModelId;
	readonly provider: ProviderId;
	readonly chosen: ModelId | undefined;
	readonly models: ProviderRows["models"];
	readonly configure: Configure;
	readonly close: () => void;
}

function ModelRows({ alias, provider, chosen, models, configure, close }: ModelRowsProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const [query, setQuery] = useState("");
	const sought = query.trim().toLowerCase();
	const found = models.filter((row) => `${row.name} ${row.model}`.toLowerCase().includes(sought));

	const choose = (model: ModelId | null) => {
		void action.run(async (ctx) => configure.setModel({ alias, provider, model }, ctx).then(close));
	};

	return (
		<>
			<Search
				aria-label={t("searchModels")}
				autoComplete="off"
				onChange={(event) => {
					setQuery(event.currentTarget.value);
				}}
				placeholder={t("searchModels")}
				value={query}
			/>
			<RowList>
				{found.length === 0 ? <RowNote>{t("noMatch")}</RowNote> : null}
				{found.map((row) => (
					<ValueRow
						data={{ "data-gateway-model": row.model }}
						key={row.model}
						label={row.name}
						onChoose={() => {
							choose(row.model);
						}}
						value={row.model === chosen ? t("chosen") : undefined}
					/>
				))}
				{chosen === undefined ? null : (
					<ActionRow
						disabled={action.pending}
						label={t("leaveOut")}
						onChoose={() => {
							choose(null);
						}}
					/>
				)}
			</RowList>
			<ErrorLine text={action.error} />
		</>
	);
}
