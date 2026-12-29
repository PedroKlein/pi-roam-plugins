// Every plugin by what it is for, each with how it stands here.
import { CheckIcon, homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { GROUPS } from "./catalog.ts";
import styles from "./guide.module.css";
import type { Shown } from "./route.ts";
import type { Standing, Standings } from "./standing.ts";

const SAID = {
	off: "switchedOff",
	missing: "notAdded",
	needsKey: "needsKey",
	notSetUp: "notSetUp",
	needsDocker: "needsDocker",
	needsMac: "needsMac",
	needsProgram: "needsProgram",
} as const satisfies Record<Exclude<Standing, "on">, string>;

export function PluginList(props: { readonly shown: Shown; readonly standings: Standings }): ReactNode {
	const { shown, standings } = props;
	const { t } = useMessages(messages);

	return GROUPS.map(({ group, plugins }) => (
		<section key={group}>
			<h2 className={styles["group"]}>{t(group)}</h2>
			<ul className={styles["bare"]}>
				{plugins.map((id) => (
					<li key={id}>
						<a
							aria-current={id === shown ? "page" : undefined}
							className={styles["plugin"]}
							data-plugin={id}
							data-standing={standings.of(id)}
							href={homePath([id], GuideApp)}
						>
							<span>{t(`${id}Name`)}</span>
							<StandingNote standing={standings.of(id)} />
						</a>
					</li>
				))}
			</ul>
		</section>
	));
}

function StandingNote({ standing }: { readonly standing: Standing }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<span className={styles["standing"]}>
			{standing === "on" ? (
				<>
					<CheckIcon /> {t("on")}
				</>
			) : (
				t(SAID[standing])
			)}
		</span>
	);
}
