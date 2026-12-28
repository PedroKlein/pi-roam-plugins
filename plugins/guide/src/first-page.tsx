// The first page: the demo, what waits to be set up, and every plugin that is missing with why it exists.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { ErrorLine, homePath, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { CHAPTERS, GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { useAdding } from "./adding.ts";
import { GROUPS, NEEDS, type PluginId } from "./catalog.ts";
import styles from "./guide.module.css";
import { PlayIcon } from "./icons.tsx";
import { Picture } from "./picture.tsx";
import type { Standings } from "./standing.ts";
import { useDemo } from "./starting.ts";
import { WebAction } from "./web-action.tsx";

export function FirstPage({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const { absent, unset } = standings;

	return (
		<div className={styles["first"]}>
			<Demo standings={standings} />
			{unset.length === 0 ? null : (
				<section className={styles["rest"]}>
					<h2>{t("finishSetup")}</h2>
					<ul className={styles["bare"]}>
						{unset.includes("gateway") ? (
							<Row id="gateway" text={t("gatewayUnset")}>
								<ButtonLink hierarchy="secondary" href={homePath(["gateway"], GuideApp)}>
									{t("setUp")}
								</ButtonLink>
							</Row>
						) : null}
						{unset.includes("web") ? (
							<Row id="web" text={t("webUnset")}>
								<WebAction hierarchy="secondary" standings={standings} />
							</Row>
						) : null}
					</ul>
				</section>
			)}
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
	const chapters = CHAPTERS.filter((id) => standings.of(id) === "on");
	const isPlayable = chapters.length > 0;

	return (
		<section>
			<p className={[styles["quiet"], styles["onPhone"]].join(" ")}>{t("guide")}</p>
			<h1>{t("demoTitle")}</h1>
			{isPlayable ? (
				<>
					<p className={[styles["lead"], styles["onWide"]].join(" ")}>{t("demoText")}</p>
					<p className={[styles["lead"], styles["onPhone"]].join(" ")}>{t("demoTextShort")}</p>
				</>
			) : (
				<p className={styles["lead"]}>{t("noDemo")}</p>
			)}
			<div className={styles["demo"]}>
				<button
					aria-label={t("playDemo")}
					className={styles["poster"]}
					disabled={!isPlayable || demo.pending}
					onClick={() => void demo.start()}
					type="button"
				>
					<div className={styles["onWide"]}>
						<Picture of="demo" />
					</div>
					<div className={styles["onPhone"]}>
						<Picture of="guard" />
					</div>
					{isPlayable ? (
						<span className={styles["play"]}>
							<span className={styles["playMark"]}>
								<PlayIcon />
							</span>
						</span>
					) : null}
				</button>
				<div className={styles["chapters"]}>
					<ol>
						{(isPlayable ? chapters : CHAPTERS).map((id) => (
							<li key={id}>
								<strong>{t(`${id}Chapter`)}</strong>
								<span>{t(`${id}ChapterText`)}</span>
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
							{t("playDemo")}
						</Button>
					) : null}
				</div>
			</div>
			<ErrorLine text={demo.error} />
		</section>
	);
}

function Row(props: { readonly id: PluginId; readonly text: string; readonly children: ReactNode }): ReactNode {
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
	const { add, pending, error, restart } = useAdding(id, isOff);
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

	return (
		<Row id={id} text={error ?? t(`${id}Why`)}>
			{action()}
		</Row>
	);
}
