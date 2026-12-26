// The board's sheets: what can be done with a provider or an alias, adding a provider, and picking an alias's model.
import { Search } from "@earendil-works/elanor-react";
import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import {
	ActionRow,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	DeleteIcon,
	DescriptionIcon,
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
import type { Resets, Setup } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Configure, KeepInFile } from "./board.tsx";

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

interface AddProviderProps extends SheetProps {
	readonly left: readonly ProviderRows[];
}

export function AddProviderSheet({ left, configure, onClose }: AddProviderProps): ReactNode {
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

export function ProviderSheet({ provider, name, setup, configure, onClose }: ProviderSheetProps): ReactNode {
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

export function AliasSheet({ alias, configure, onClose }: AliasSheetProps): ReactNode {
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
	readonly provider: ProviderId;
	readonly name: string;
	readonly chosen: ModelId | undefined;
	readonly models: ProviderRows["models"];
}

export function ModelSheet({ alias, provider, name, chosen, models, configure, onClose }: ModelSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(configure);
	const [query, setQuery] = useState("");
	const sought = query.trim().toLowerCase();
	const found = models.filter((row) => `${row.name} ${row.model}`.toLowerCase().includes(sought));

	return (
		<RowSheet Icon={NeurologyIcon} line={null} onClose={onClose} title={t("modelAt", alias, name)}>
			{({ close }) => {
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
			}}
		</RowSheet>
	);
}

interface FileSheetProps {
	readonly path: string;
	readonly keep: KeepInFile;
	readonly onClose: () => void;
}

export function FileSheet({ path, keep, onClose }: FileSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(keep);
	const [typed, setTyped] = useState(path);

	return (
		<RowSheet Icon={DescriptionIcon} line={null} onClose={onClose} title={t("settingsFile")}>
			{({ close }) => {
				const keepAt = (next: string) => {
					void action.run(async (ctx) => keep.keepIn({ path: next }, ctx).then(close));
				};

				const submit = () => {
					if (typed.trim() !== "") {
						keepAt(typed);
					}
				};

				return (
					<>
						<RowList>
							<RowNote>{t("fileHint")}</RowNote>
							<InputRow
								data={{ "data-gateway-file-path": "" }}
								label={t("filePath")}
								onChange={setTyped}
								onSubmit={submit}
								placeholder={t("filePlaceholder")}
								value={typed}
							/>
							<RowNote>{`${t("fileExists")} ${t("fileNever")}`}</RowNote>
							<ActionRow
								disabled={action.pending || typed.trim() === ""}
								label={t("keepInFile")}
								onChoose={submit}
								plain
							/>
							{path === "" ? null : (
								<ActionRow
									disabled={action.pending}
									label={t("stopFile")}
									onChoose={() => {
										keepAt("");
									}}
									plain
								/>
							)}
						</RowList>
						<ErrorLine text={action.error} />
					</>
				);
			}}
		</RowSheet>
	);
}
