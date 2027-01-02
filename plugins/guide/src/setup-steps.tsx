// Setting up one plugin: its steps in order, each with what Guide found, and how to go on.
import { Button } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, homePath, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { NEEDS, type PluginId, readmeOf, type SetupId } from "./catalog.ts";
import { GatewayNames } from "./gateway-names.tsx";
import { GatewaySetup } from "./gateway-setup.tsx";
import styles from "./guide.module.css";
import { PlacesSetup } from "./places-setup.tsx";
import type { Standings } from "./standing.ts";

interface Shown {
	readonly id: SetupId;
	readonly standings: Standings;
}

interface Step {
	readonly key: string;
	readonly title: string;
	readonly text?: string;
	/** Left out where Guide can't tell. */
	readonly done?: boolean;
	readonly action?: ReactNode;
}

export function SetupSteps({ id, standings }: Shown): ReactNode {
	const { t } = useMessages(messages);
	const { checks } = standings;
	const steps = useSteps(id, standings);
	const isReady = standings.of(id) === "on";
	const now = steps.findIndex(({ done }) => done === false);
	const name = t(`${id}Name`);

	return (
		<section data-setup={isReady ? "ready" : "open"}>
			<h1 className={styles["problem"]}>{isReady ? t("isReady", name) : t("setUpNamed", name)}</h1>
			<p className={styles["does"]}>{t(`${id}Setup`)}</p>
			<ol className={styles["steps"]}>
				{steps.map(({ key, title, text, done, action }, index) => (
					<li data-done={done === true} data-now={index === now} data-step={key} key={key}>
						<span className={styles["stepMark"]}>{done === true ? <CheckIcon /> : index + 1}</span>
						<div>
							<h2>{title}</h2>
							{text === undefined ? null : <p>{text}</p>}
							{action === undefined ? null : <div className={styles["stepAction"]}>{action}</div>}
						</div>
					</li>
				))}
			</ol>
			<ErrorLine text={checks.error} />
			{id === "gateway" ? <GatewaySetup standings={standings} /> : null}
			{id === "places" ? <PlacesSetup standings={standings} /> : null}
		</section>
	);
}

function useSteps(id: SetupId, standings: Standings): readonly Step[] {
	const { t } = useMessages(messages);
	const { checks } = standings;

	const looked = (NEEDS[id] ?? []).map((need): Step => {
		const here = checks.isHere(need);
		const missing = here === undefined ? t("checking") : t(`${need}Missing`);

		return {
			key: need,
			title: t(`${need}Need`),
			text: here === true ? t("youHaveIt") : missing,
			done: here,
			action:
				here === false ? (
					<Button
						data-check-again=""
						hierarchy="secondary"
						onClick={() => {
							checks.again(need);
						}}
						pending={checks.pending}
					>
						{t("checkAgain")}
					</Button>
				) : undefined,
		};
	});

	return [{ key: "added", title: t("isAdded", t(`${id}Name`)), done: true }, ...looked, ...useOwnSteps(id, standings)];
}

function useOwnSteps(id: SetupId, standings: Standings): readonly Step[] {
	const { t } = useMessages(messages);
	const { pi, gateway, sandbox, web, providers } = standings;

	switch (id) {
		case "sandboxes": {
			return [
				{
					key: "image",
					title: t("imageStep"),
					text: t("imageText"),
					action:
						sandbox === undefined ? undefined : (
							<OpenSettings label={t("openSettings")} pi={pi} thing={sandbox} />
						),
				},
				{ key: "start", title: t("sandboxStart"), text: t("sandboxStartText") },
			];
		}

		case "web": {
			const canSearch = standings.of("web") === "on";

			return [
				{
					key: "key",
					title: t("keyStep"),
					text: canSearch ? t("keyHere") : t("webUnset"),
					done: canSearch,
					action:
						web === undefined ? undefined : (
							<OpenSettings label={canSearch ? t("openSettings") : t("addKey")} pi={pi} thing={web} />
						),
				},
				{ key: "ask", title: t("webTry"), text: t("webTryText") },
			];
		}

		case "gateway": {
			const isSet = standings.of("gateway") === "on";

			return [
				{
					key: "providers",
					title: t("providerNeed"),
					text:
						providers.length === 0
							? t("providerMissing")
							: t(
									"providerHere",
									providers.map(({ name }) => name),
								),
					done: providers.length > 0,
				},
				{
					key: "names",
					title: t("namesStep"),
					text: isSet ? undefined : t("namesText"),
					done: isSet,
					action:
						isSet && gateway !== undefined ? <GatewayNames gateway={gateway} providers={providers} /> : undefined,
				},
				{ key: "use", title: t("namesUse"), text: t("namesUseText") },
			];
		}

		case "oidc": {
			return [
				{
					key: "file",
					title: t("oidcFile"),
					text: t("oidcFileText"),
					action: <Readme id={id} />,
				},
			];
		}

		case "browser":
		case "mockups":
		case "presentations":
		case "explainers":
		case "places":
		case "away":
		case "themes":
		case "repos": {
			return [{ key: "use", title: t(`${id}Use`), text: t(`${id}UseText`) }];
		}
	}
}

function OpenSettings(props: {
	readonly label: string;
	readonly pi: Standings["pi"];
	readonly thing: ThingId;
}): ReactNode {
	const { label, pi, thing } = props;
	const links = useLinks();

	return (
		<Button
			hierarchy="secondary"
			onClick={() => {
				links.open({ kind: "thing", workspace: pi, thing }, { kind: "settings" });
			}}
		>
			{label}
		</Button>
	);
}

function Readme({ id }: { readonly id: PluginId }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<a href={readmeOf(id)} rel="noreferrer" target="_blank">
			{t("readReadme")}
		</a>
	);
}

/** Every plugin that is on and needs something, on the first page: what it needs first, the others after them. */
export function SetupList({
	standings,
	ids,
}: {
	readonly standings: Standings;
	readonly ids: readonly SetupId[];
}): ReactNode {
	const { t } = useMessages(messages);
	const open = ids.filter((id) => standings.of(id) !== "on");
	const ready = ids.filter((id) => standings.of(id) === "on");

	return (
		<section className={styles["rest"]} data-setups="">
			<h2>{t("setUp")}</h2>
			<p className={styles["quiet"]}>{t("setupCount", open.length)}</p>
			<ul className={styles["bare"]}>
				{[...open, ...ready].map((id) => (
					<SetupRow id={id} key={id} standings={standings} />
				))}
			</ul>
		</section>
	);
}

function SetupRow({ id, standings }: Shown): ReactNode {
	const { t } = useMessages(messages);
	const standing = standings.of(id);
	const lack = standings.lackOf(id);
	const isReady = standing === "on";
	const missing = lack === undefined ? t(`${id}Setup`) : t("lacks", t(`${lack}Need`), t(`${lack}Missing`));

	return (
		<li className={styles["setup"]} data-row={id} data-standing={standing}>
			<a href={homePath([id], GuideApp)}>{t(`${id}Name`)}</a>
			<p>{isReady ? t(`${id}Setup`) : missing}</p>
			<span className={styles["standing"]}>
				{isReady ? (
					<>
						<CheckIcon /> {t("ready")}
					</>
				) : (
					t(standing === "off" || standing === "missing" ? "notAdded" : standing)
				)}
			</span>
			<a className={styles["setupGo"]} href={homePath([id], GuideApp)}>
				{isReady ? t("look") : t("setUp")}
			</a>
		</li>
	);
}
