// Where the tour ends: the plugins it didn't go into, each with what it is for.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { ErrorLine, homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { PLUGINS, type PluginId } from "./catalog.ts";
import { Row } from "./first-page.tsx";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";
import { useDemo } from "./starting.ts";
import { TOUR } from "./stops.ts";

const TOURED: readonly PluginId[] = TOUR;

export function More({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const demo = useDemo();
	const { absent, unset } = standings;
	const others = PLUGINS.filter((id) => !TOURED.includes(id) && !absent.includes(id));

	return (
		<div className={styles["first"]}>
			<h1>{t("tourDone")}</h1>
			<p className={styles["lead"]}>{t("tourDoneText", others.length)}</p>
			<ul className={styles["bare"]}>
				{others.map((id) => (
					<Row id={id} key={id} text={t(`${id}Why`)}>
						<ButtonLink hierarchy="secondary" href={homePath([id], GuideApp)}>
							{unset.includes(id) ? t("setUp") : t("look")}
						</ButtonLink>
					</Row>
				))}
			</ul>
			<div className={styles["moreEnd"]}>
				<ButtonLink hierarchy="primary" href={homePath([], GuideApp)}>
					{t("backToGuide")}
				</ButtonLink>
				<Button hierarchy="tertiary" onClick={() => void demo.start()} pending={demo.pending}>
					{t("tourAgain")}
				</Button>
			</div>
			<ErrorLine text={demo.error} />
		</div>
	);
}
