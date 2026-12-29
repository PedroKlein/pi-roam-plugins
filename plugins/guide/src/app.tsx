// Guide's page: every plugin on the left, and the demo with what is missing, or one plugin.
import { type AppProps, homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { PLUGINS } from "./catalog.ts";
import { FirstPage } from "./first-page.tsx";
import styles from "./guide.module.css";
import { More } from "./more.tsx";
import { PluginList } from "./plugin-list.tsx";
import { PluginPage } from "./plugin-page.tsx";
import type { Shown } from "./route.ts";
import { type Standings, useStandings } from "./standing.ts";

export function GuideAppView({ route }: AppProps<Shown>): ReactNode {
	const { t } = useMessages(messages);
	const standings = useStandings();
	const shown = route.value;

	if (standings === undefined) {
		return null;
	}

	return (
		<div className={styles["app"]} data-guide={shown ?? "first"}>
			<div className={styles["page"]}>
				<nav aria-label={t("plugins")} className={styles["nav"]}>
					<a className={styles["brand"]} href={homePath([], GuideApp)}>
						{t("guide")}
					</a>
					<Count standings={standings} />
					<PluginList shown={shown} standings={standings} />
				</nav>
				<main className={styles["main"]}>
					{shown === undefined ? <FirstPage standings={standings} /> : null}
					{shown === "more" ? <More standings={standings} /> : null}
					{shown === undefined || shown === "more" ? null : (
						<PluginPage id={shown} key={shown} standings={standings} />
					)}
				</main>
			</div>
		</div>
	);
}

function Count({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const { added, unset } = standings;
	const all = t("count", added, PLUGINS.length);

	return <p className={styles["count"]}>{unset.length === 0 ? all : `${all}, ${t("countSetup", unset.length)}`}</p>;
}
