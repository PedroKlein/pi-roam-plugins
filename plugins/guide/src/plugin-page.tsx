// One plugin: the problem it is for, what it does, what it needs, and the one thing to do next with it.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useLinks, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { useAdding } from "./adding.ts";
import { NEEDS, type PluginId, readmeOf } from "./catalog.ts";
import { GatewaySetup } from "./gateway-setup.tsx";
import styles from "./guide.module.css";
import { Needs } from "./needs.tsx";
import { Picture } from "./picture.tsx";
import type { Standings } from "./standing.ts";
import { useDemo } from "./starting.ts";
import { WebAction } from "./web-action.tsx";

interface Shown {
	readonly id: PluginId;
	readonly standings: Standings;
}

export function PluginPage({ id, standings }: Shown): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();
	const isOwner = me?.kind === "person" && me.owner;

	return (
		<article className={styles["detail"]}>
			<h1 className={styles["name"]}>{t(`${id}Name`)}</h1>
			<p className={styles["problem"]}>{t(`${id}Head`)}</p>
			<p className={styles["does"]}>{t(`${id}Does`)}</p>
			{id === "gateway" && standings.of(id) === "notSetUp" ? (
				<GatewaySetup isOwner={isOwner} standings={standings} />
			) : (
				<>
					<Next id={id} isOwner={isOwner} standings={standings} />
					{isOwner && NEEDS[id] !== undefined ? <Needs id={id} /> : null}
				</>
			)}
			<Picture of={id} />
			<div className={styles["facts"]}>
				<section>
					<h2>{t("goodFor")}</h2>
					<ul>
						<li>{t(`${id}Good1`)}</li>
						<li>{t(`${id}Good2`)}</li>
						<li>{t(`${id}Good3`)}</li>
					</ul>
				</section>
				<section>
					<h2>{t("whatItWont")}</h2>
					<p>{t(`${id}Limit`)}</p>
					<p>
						<a href={readmeOf(id)} rel="noreferrer" target="_blank">
							{t("readReadme")}
						</a>
					</p>
				</section>
			</div>
		</article>
	);
}

function Next({ id, standings, isOwner }: Shown & { readonly isOwner: boolean }): ReactNode {
	const { t } = useMessages(messages);
	const standing = standings.of(id);
	const adding = useAdding(id, standing === "off");

	if (standing === "missing" || standing === "off") {
		if (!isOwner) {
			return <p className={styles["quiet"]}>{t("askOwner")}</p>;
		}

		return (
			<>
				<div className={styles["actions"]}>
					<Button data-add={id} hierarchy="primary" onClick={() => void adding.add()} pending={adding.pending}>
						{standing === "off" ? t("switchOn") : t("addNamed", t(`${id}Name`))}
					</Button>
					<span className={styles["quiet"]}>{adding.restart ? t("needsRestart") : t("fromFolder")}</span>
				</div>
				<ErrorLine text={adding.error} />
			</>
		);
	}

	if (id === "web" && standing === "needsKey") {
		return (
			<div className={styles["actions"]}>
				<WebAction hierarchy="primary" standings={standings} />
				<span className={styles["quiet"]}>{t("webUnset")}</span>
			</div>
		);
	}

	if (id === "ask" || id === "plan" || id === "guard") {
		return <TryIt guard={id === "guard" && isOwner ? standings.guard : undefined} pi={standings.pi} />;
	}

	return null;
}

function TryIt({ guard, pi }: Pick<Standings, "guard" | "pi">): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const demo = useDemo();

	return (
		<>
			<div className={styles["actions"]}>
				<Button data-play-demo="" hierarchy="primary" onClick={() => void demo.start()} pending={demo.pending}>
					{t("tryIt")}
				</Button>
				{guard === undefined ? null : (
					<Button
						hierarchy="secondary"
						onClick={() => {
							links.open({ kind: "thing", workspace: pi, thing: guard }, { kind: "settings" });
						}}
					>
						{t("changeRules")}
					</Button>
				)}
				<span className={styles["quiet"]}>{t("tryNote")}</span>
			</div>
			<ErrorLine text={demo.error} />
		</>
	);
}
