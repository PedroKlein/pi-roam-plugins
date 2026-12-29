// The parked sessions, for one look at them and back.
import { Button } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { idOfRow, rankOf, useAsked, useFocus, useParking, useSessions } from "./focus-here.ts";
import { FullPage, InkButton, isApproval, NotePaper, PageHead, useFocusLine, useStands } from "./focus-page.tsx";
import { openBegin, openPickUp } from "./focus-routes.ts";
import { KeepNotes } from "./standings.ts";

/** Every parked session with its note. */
export function ParkedPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const [here] = useFocus();
	const parking = useParking();
	const rows = useSessions();
	const requests = useAsked();
	const stands = useStands();
	const saying = useAction();
	const { parked = [], send } = parking ?? {};

	const notes = parked
		.map((note) => ({ ...note, row: rows?.find((each) => idOfRow(each) === note.session) }))
		.sort((a, b) => rankOf(a.row, requests) - rankOf(b.row, requests));

	return (
		<FullPage close={close} name="parked">
			<KeepNotes fresh />
			<PageHead line={useFocusLine(here)} title={t("sessionsParked", parked.length)}>
				<Button hierarchy="primary" onClick={close}>
					{t(here === undefined ? "close" : "backToFocus")}
				</Button>
			</PageHead>
			<div className={styles["notes"]}>
				{notes.map(({ session, name, standing, words, row }) => {
					const asks = requests.find(({ workspace }) => workspace === row?.row);

					return (
						<NotePaper
							key={session}
							name={row?.name ?? name}
							onWords={(own) => void saying.run(async (context) => send?.say({ session, words: own }, context))}
							standing={standing}
							stands={stands(row, asks)}
							words={words}
						>
							{asks === undefined ? null : (
								<InkButton
									onClick={() => {
										openPickUp({ session });
									}}
								>
									{t(isApproval(asks) ? "allowOrNot" : "answer")}
								</InkButton>
							)}
							{row === undefined ? (
								<InkButton
									onClick={() =>
										void saying.run(async (context) => send?.take({ sessions: [session] }, context))
									}
								>
									{t("remove")}
								</InkButton>
							) : (
								<InkButton
									onClick={() => {
										openBegin({ session, goal: standing?.wanted ?? row.name });
									}}
								>
									{t("switchTo")}
								</InkButton>
							)}
						</NotePaper>
					);
				})}
			</div>
		</FullPage>
	);
}
