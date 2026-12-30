// Coming back to the parked sessions, one at a time: the note beside what the session asks or did.
import { Button } from "@earendil-works/elanor-react";
import type { RequestId, SessionId } from "@earendil-works/pi-roam/v1";
import {
	CloseSmallIcon,
	RequestSheet,
	useAction,
	useLinks,
	useMessages,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { idOfRow, rankOf, useAsked, useFocus, useParking, useSessions } from "./focus-here.ts";
import { FullPage, NotePaper, PageHead, useFocusLine, useStands } from "./focus-page.tsx";
import { givenPickUp, openBegin } from "./focus-routes.ts";
import { KeepNotes } from "./standings.ts";

/** Those that need the person first, then those that ended, then those at work. */
export function PickUpPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const [given] = useState(givenPickUp);
	const [skipped, setSkipped] = useState<readonly SessionId[]>([]);
	const [here] = useFocus();
	const parking = useParking();
	const rows = useSessions();
	const requests = useAsked();
	const stands = useStands();
	const focusLine = useFocusLine(here);
	const links = useLinks();
	const acting = useAction();
	const { parked = [], send } = parking ?? {};

	const line = parked
		.filter(({ session }) => !skipped.includes(session))
		.map((note) => {
			const row = rows?.find((each) => idOfRow(each) === note.session);
			const asks = requests.find(({ workspace }) => workspace === row?.row);
			const rank = note.session === given.session ? -1 : rankOf(row, requests);

			return { ...note, row, asks, rank, since: asks?.raisedAt ?? row?.touchedAt ?? 0 };
		})
		.sort((a, b) => a.rank - b.rank || a.since - b.since);

	const [first, ...then] = line;
	const asking = useRef<SessionId>(undefined);

	const answered = useEffectEvent((session: SessionId) => {
		if (here === undefined) {
			void acting.run(async (context) => send?.take({ sessions: [session] }, context));
		} else {
			close();
		}
	});

	// An answered request leaves the Inbox at once, and its session is then no longer the first.
	useEffect(() => {
		const before = asking.current;
		asking.current = first?.asks === undefined ? undefined : first.session;

		if (before !== undefined && !requests.some(({ workspace }) => workspace === before)) {
			answered(before);
		}
	}, [first, requests]);

	if (parking === undefined || rows === undefined) {
		return null;
	}

	if (first === undefined) {
		return (
			<FullPage close={close} name="pick-up">
				<PageHead line={t("allPickedUp")} title={t("pickUp")}>
					<Button hierarchy="primary" onClick={close}>
						{t("close")}
					</Button>
				</PageHead>
			</FullPage>
		);
	}

	const { session, row, asks, standing, words } = first;
	const name = row?.name ?? first.name;
	const take = async (...sessions: SessionId[]) => acting.run(async (context) => send?.take({ sessions }, context));
	const reached = given.reached === undefined ? "" : `${t("isDone", given.reached)} `;

	return (
		<FullPage close={close} name="pick-up">
			<KeepNotes fresh />
			<PageHead
				line={here === undefined ? `${reached}${t("sessionsWait", line.length)}` : focusLine}
				title={here === undefined ? t("pickUp") : name}
			>
				<Button hierarchy="tertiary" onClick={close}>
					{t(here === undefined ? "notNow" : "backToFocus")}
				</Button>
			</PageHead>
			<div className={styles["pickUp"]} key={session}>
				<NotePaper
					name={name}
					session={session}
					onWords={(own) => void acting.run(async (context) => send?.say({ session, words: own }, context))}
					standing={standing}
					stands={stands(row, asks)}
					words={words}
				/>
				<section className={styles["ask"]} data-pick-up={session}>
					{asks === undefined ? <h2>{stands(row, asks)}</h2> : <Asks key={asks.request} request={asks.request} />}
					<span className={styles["askActs"]}>
						{row === undefined ? null : (
							<Button
								hierarchy={asks === undefined ? "primary" : "tertiary"}
								onClick={() =>
									void (here === undefined ? take(session) : Promise.resolve()).then(() => {
										close();
										links.open({ kind: "workspace", workspace: session });
									})
								}
							>
								{t("openIt")}
							</Button>
						)}
						{row === undefined ? null : (
							<Button
								hierarchy="tertiary"
								onClick={() => {
									openBegin({ session, goal: standing?.wanted ?? name });
								}}
							>
								{t("focusOnThis")}
							</Button>
						)}
						{here !== undefined || then.length === 0 ? null : (
							<Button
								hierarchy="tertiary"
								onClick={() => {
									setSkipped([...skipped, session]);
								}}
							>
								{t("skip")}
							</Button>
						)}
						{here === undefined ? (
							<Button hierarchy="tertiary" onClick={() => void take(session)}>
								{t("removeNote")}
							</Button>
						) : null}
					</span>
				</section>
				{here !== undefined || then.length === 0 ? null : (
					<aside className={styles["then"]}>
						<h2>{t("thenThese")}</h2>
						<ul>
							{then.map((each) => (
								<li key={each.session}>
									<b>{each.row?.name ?? each.name}</b>
									<small>{each.asks?.description ?? stands(each.row, each.asks)}</small>
									<button
										aria-label={t("removeNoteOf", each.row?.name ?? each.name)}
										className={styles["drop"]}
										onClick={() => void take(each.session)}
										type="button"
									>
										<CloseSmallIcon />
									</button>
								</li>
							))}
						</ul>
						<Button
							hierarchy="tertiary"
							onClick={() => void take(...parked.map((note) => note.session))}
							pending={acting.pending}
						>
							{t("removeAll", parked.length)}
						</Button>
					</aside>
				)}
			</div>
		</FullPage>
	);
}

function Asks({ request }: { readonly request: RequestId }): ReactNode {
	return <RequestSheet requester="" state={useRequest(request)} />;
}
