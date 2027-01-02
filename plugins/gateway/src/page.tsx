// The gateway's page: its aliases, each with who answers it now, and its providers in the order they are tried.
import { Button, Tabs } from "@earendil-works/elanor-react";
import type { ModelId, ProviderId, ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { ErrorLine, type ThingViewProps, useAction, useMessages, useThings } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type ReactNode, useEffect, useState } from "react";
import { GatewayKind, type Rest } from "../contract.ts";
import { messages } from "../messages.ts";
import { AliasList } from "./aliases.tsx";
import { SettingsFile } from "./file.tsx";
import styles from "./page.module.css";
import { ProviderList } from "./providers.tsx";
import { inOrder, restingAt } from "./setup.ts";
import { type Open, OpenSheet } from "./sheets.tsx";

export const PAGE_READ = ["setup", "resting", "file"] as const;

type Props = ThingViewProps<typeof GatewayKind, typeof PAGE_READ>;
export type Configure = NonNullable<Props["held"]["can"]["configure"]>;
export type KeepInFile = NonNullable<Props["held"]["can"]["keep"]>;

type Tab = "aliases" | "providers";

export function GatewayPage({ workspace, thing, held }: Props): ReactNode {
	const { t } = useMessages(messages);
	const { setup, resting, file } = held.data;
	const configure = held.can.configure;
	const offered = useSessionModels(workspace, "new");
	const rows = offered.kind === "ready" ? offered.rows.filter(({ provider }) => provider !== thing) : [];
	const now = useNow(resting);
	const rests = restingAt(resting, now);
	const action = useAction(configure);
	const [tab, setTab] = useState<Tab>(setup.aliases.length === 0 ? "providers" : "aliases");
	const [open, setOpen] = useState<Open>();
	const gateways = useThings(workspace, { kind: GatewayKind });
	const name = gateways.kind === "ready" ? gateways.rows.find((row) => row.thing === thing)?.name : undefined;

	const names = {
		provider: (provider: ProviderId) =>
			rows.find((row) => row.provider === provider)?.name ?? (offered.kind === "loading" ? "…" : t("goneProvider")),
		model: (provider: ProviderId, model: ModelId) => modelName(rows, provider, model),
	};

	const status = () => {
		if (setup.providers.length === 0) {
			return t("noProviders");
		}

		if (rests.length === 0) {
			return t("everyoneAwake");
		}

		const said = rests.map(({ provider, until }) => t("isResting", names.provider(provider), until)).join(", ");
		const awake = inOrder(setup).filter((provider) => !rests.some((rest) => rest.provider === provider));

		const stuck = setup.aliases.filter(
			({ models }) => models.length > 0 && !models.some(({ provider }) => awake.includes(provider)),
		);

		return `${said}. ${stuck.length === 0 ? t("allAnswered") : t("notAnswered", stuck.map(({ alias }) => alias).join(", "))}`;
	};

	const shared = { setup, rests, now, names, configure, onOpen: setOpen };

	return (
		<div className={styles["page"]} data-gateway-page="">
			<header className={styles["head"]}>
				<h1 className={styles["title"]}>{name === undefined || name === "" ? t("gateway") : name}</h1>
				<SettingsFile keep={held.can.keep} path={file.path} />
			</header>
			<p className={styles["status"]}>{status()}</p>
			{file.missing.length === 0 ? null : (
				<p className={styles["status"]}>{t("fileMissing", file.missing.join(", "))}</p>
			)}
			<Tabs.Root
				onValueChange={(next) => {
					setTab(next as Tab);
				}}
				value={tab}
			>
				<div className={styles["bar"]}>
					<Tabs.List className={styles["tabs"]} aria-label={t("gateway")}>
						<Tabs.Tab className={styles["tab"]} data-gateway-tab="aliases" value="aliases">
							{t("aliases")} <span className={styles["count"]}>{setup.aliases.length}</span>
						</Tabs.Tab>
						<Tabs.Tab className={styles["tab"]} data-gateway-tab="providers" value="providers">
							{t("providers")} <span className={styles["count"]}>{setup.providers.length}</span>
						</Tabs.Tab>
						<Tabs.Indicator className={styles["indicator"]} />
					</Tabs.List>
					{configure === undefined ? null : (
						<Button
							data-gateway-add=""
							hierarchy="tertiary"
							onClick={() => {
								setOpen({ kind: tab === "aliases" ? "add-alias" : "add-provider" });
							}}
						>
							{t(tab === "aliases" ? "addAlias" : "addProvider")}
						</Button>
					)}
				</div>
				<ErrorLine text={file.problem === "" ? action.error : t("fileProblem", file.problem)} />
				<Tabs.Panel className={styles["panel"]} value="aliases">
					<AliasList {...shared} />
				</Tabs.Panel>
				<Tabs.Panel className={styles["panel"]} value="providers">
					<ProviderList {...shared} action={action} />
				</Tabs.Panel>
			</Tabs.Root>
			{open === undefined || configure === undefined ? null : (
				<OpenSheet
					configure={configure}
					names={names}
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
