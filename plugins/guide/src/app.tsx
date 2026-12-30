// Guide's app: every plugin and Guide's sessions on the left, and the tour with what is missing, one plugin or a session.
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type AppProps,
	homePath,
	useAction,
	useHost,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { SessionFrame } from "@earendil-works/pi-roam/v1/web/coding";
import { type ReactNode, useEffect, useState } from "react";
import { GuideApp, Home, Shelf } from "../contract.ts";
import { messages } from "../messages.ts";
import { PLUGINS } from "./catalog.ts";
import { FirstPage } from "./first-page.tsx";
import styles from "./guide.module.css";
import { More } from "./more.tsx";
import { PluginList } from "./plugin-list.tsx";
import { PluginPage } from "./plugin-page.tsx";
import type { Shown } from "./route.ts";
import { type Standings, useStandings } from "./standing.ts";

const CHILDREN = ["children"] as const;

export function GuideAppView({ route, path }: AppProps<Shown>): ReactNode {
	const { t } = useMessages(messages);
	const standings = useStandings();
	const shown = route.value;
	const last = path.at(-1);
	const session = last?.kind === SessionWorkspace.name && last.present ? sessionOf(last.workspace) : undefined;
	const home = useOwnHome(path.find(({ kind }) => kind === Home.name)?.workspace);

	if (standings === undefined) {
		return null;
	}

	return (
		<div className={styles["app"]} data-guide={session === undefined ? (shown ?? "first") : "session"}>
			<div className={styles["page"]}>
				<nav aria-label={t("plugins")} className={styles["nav"]}>
					<a className={styles["brand"]} href={homePath([], GuideApp)}>
						{t("guide")}
					</a>
					<Count standings={standings} />
					{home === undefined ? null : <Sessions home={home} shown={session} />}
					<PluginList shown={shown} standings={standings} />
				</nav>
				{session === undefined ? (
					<main className={styles["main"]}>
						{shown === undefined ? <FirstPage standings={standings} /> : null}
						{shown === "more" ? <More standings={standings} /> : null}
						{shown === undefined || shown === "more" ? null : (
							<PluginPage id={shown} key={shown} standings={standings} />
						)}
					</main>
				) : (
					<main className={styles["session"]}>
						<a className={styles["backOnPhone"]} href={homePath([], GuideApp)}>
							{t("guide")}
						</a>
						<SessionFrame key={session} session={session} />
					</main>
				)}
			</div>
		</div>
	);
}

/** The reader's place for Guide's sessions: the one on the path, else their own once they have one. */
function useOwnHome(onPath: WorkspaceId | undefined): WorkspaceId | undefined {
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction();
	const [own, setOwn] = useState<WorkspaceId>();

	useEffect(() => {
		if (onPath !== undefined) {
			return;
		}

		void overlap(async (context) => host.root(async (ctx) => (await ctx.get(Shelf, {})).home({}, ctx), context)).then(
			(answer) => {
				setOwn(answer.kind === "done" ? (answer.value ?? undefined) : undefined);
			},
		);
	}, [host, overlap, onPath]);

	return onPath ?? own;
}

function Sessions(props: { readonly home: WorkspaceId; readonly shown: SessionId | undefined }): ReactNode {
	const { home, shown } = props;
	const { t } = useMessages(messages);
	const links = useLinks();
	const place = useWorkspace(home, CHILDREN);
	const rows = place.kind === "ready" ? place.held.data.children.rows : [];
	const sessions = rows.filter(({ kind }) => kind === SessionWorkspace.name);

	return sessions.length === 0 ? null : (
		<section data-guide-sessions="">
			<h2 className={styles["group"]}>{t("yourSessions")}</h2>
			<ul className={styles["bare"]}>
				{sessions.map(({ workspace, name }) => (
					<li key={workspace}>
						<a
							aria-current={(workspace as string) === shown ? "page" : undefined}
							className={styles["plugin"]}
							data-guide-session=""
							data-standing="on"
							href={links.href({ kind: "workspace", workspace })}
						>
							{name}
						</a>
					</li>
				))}
			</ul>
		</section>
	);
}

function Count({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const { added, unset } = standings;
	const all = t("count", added, PLUGINS.length);

	return <p className={styles["count"]}>{unset.length === 0 ? all : `${all}, ${t("countSetup", unset.length)}`}</p>;
}
