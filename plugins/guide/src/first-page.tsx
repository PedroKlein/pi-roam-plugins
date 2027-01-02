// The first page: the tour, how the plugins with needs of their own stand, and every plugin that is missing with why it exists.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { ErrorLine, homePath, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { useAdding } from "./adding.ts";
import { GROUPS, NEEDS, type PluginId, SETUPS } from "./catalog.ts";
import styles from "./guide.module.css";
import { Picture } from "./picture.tsx";
import { SetupList } from "./setup-steps.tsx";
import type { Standings } from "./standing.ts";
import { useDemo } from "./starting.ts";
import { TOUR } from "./stops.ts";

export function FirstPage({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();
	const isOwner = me?.kind === "person" && me.owner;
	const { absent } = standings;
	const setups = SETUPS.filter((id) => !absent.includes(id));

	return (
		<div className={styles["first"]}>
			<Demo standings={standings} />
			{isOwner && setups.length > 0 ? <SetupList ids={setups} standings={standings} /> : null}
			<section className={styles["rest"]}>
				<h2>{t("notAddedYet")}</h2>
				{absent.length === 0 ? <p>{t("allAdded")}</p> : null}
				{GROUPS.map(({ group, plugins }) => {
					const missing = plugins.filter((id) => absent.includes(id));

					return missing.length === 0 ? null : (
						<section key={group}>
							<h3>{t(group)}</h3>
							<ul className={styles["bare"]}>
								{missing.map((id) => (
									<Missing id={id} isOff={standings.of(id) === "off"} key={id} />
								))}
							</ul>
						</section>
					);
				})}
			</section>
		</div>
	);
}

function Demo({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const demo = useDemo();
	const stops = TOUR.filter((id) => !standings.absent.includes(id));
	const isPlayable = stops.length > 0;

	return (
		<section>
			<p className={[styles["quiet"], styles["onPhone"]].join(" ")}>{t("guide")}</p>
			<h1>{t("demoTitle")}</h1>
			<p className={styles["lead"]}>{isPlayable ? t("demoText") : t("noDemo")}</p>
			<div className={styles["demo"]}>
				<button
					aria-label={t("startTour")}
					className={styles["poster"]}
					disabled={!isPlayable || demo.pending}
					onClick={() => void demo.start()}
					type="button"
				>
					<Picture of={isDark() ? "demoDark" : "demo"} />
				</button>
				<div className={styles["chapters"]}>
					<ol>
						{(isPlayable ? stops : TOUR).map((id) => (
							<li key={id}>
								<strong>{t(`${id}Name`)}</strong>
								<span>{t(`${id}Stop`)}</span>
							</li>
						))}
					</ol>
					{isPlayable ? (
						<Button
							data-play-demo=""
							hierarchy="primary"
							onClick={() => void demo.start()}
							pending={demo.pending}
						>
							{t("startTour")}
						</Button>
					) : null}
				</div>
			</div>
			<ErrorLine text={demo.error} />
		</section>
	);
}

function isDark(): boolean {
	const { colorScheme } = getComputedStyle(document.documentElement);

	return colorScheme === "dark" || (colorScheme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
}

/** One plugin of a list, with a few words on it. */
export function Row(props: { readonly id: PluginId; readonly text: string; readonly children: ReactNode }): ReactNode {
	const { id, text, children } = props;
	const { t } = useMessages(messages);

	return (
		<li className={styles["row"]} data-row={id}>
			<div>
				<a href={homePath([id], GuideApp)}>{t(`${id}Name`)}</a>
				<p>{text}</p>
			</div>
			{children}
		</li>
	);
}

/** One that has needs of its own is added from its page, which says them. */
function Missing({ id, isOff }: { readonly id: PluginId; readonly isOff: boolean }): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();
	const { add, pending, error, restart } = useAdding(id);
	const label = isOff ? t("switchOn") : t("add");

	const action = () => {
		if (me?.kind !== "person") {
			return null;
		}

		if (!me.owner) {
			return <span className={styles["quiet"]}>{t("askOwner")}</span>;
		}

		if (restart) {
			return <span className={styles["quiet"]}>{t("needsRestart")}</span>;
		}

		return NEEDS[id] === undefined || isOff ? (
			<Button data-add={id} hierarchy="secondary" onClick={() => void add()} pending={pending}>
				{label}
			</Button>
		) : (
			<ButtonLink data-add={id} hierarchy="secondary" href={homePath([id], GuideApp)}>
				{label}
			</ButtonLink>
		);
	};

	const needs = (NEEDS[id] ?? []).map((need) => t(`${need}Need`));
	const why = needs.length === 0 ? t(`${id}Why`) : t("whyAndNeeds", t(`${id}Why`), needs);

	return (
		<Row id={id} text={error ?? why}>
			{action()}
		</Row>
	);
}
