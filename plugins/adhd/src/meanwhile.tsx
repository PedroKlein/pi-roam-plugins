// What a focus puts above the message box: what to do while Pi works, a way back from a session outside the focus, and
// after it the note of a session that is parked still.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	DraftIcon,
	useAction,
	useLinks,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { ChangesPaneToken } from "@earendil-works/pi-roam/v1/web/vcs";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { Choose } from "./choose.tsx";
import styles from "./focus.module.css";
import {
	type FocusHere,
	hasNothing,
	idOfRow,
	useAsked,
	useFocus,
	useParking,
	useSessions,
	useTimeLeft,
} from "./focus-here.ts";
import { InkButton, NotePaper, useStands } from "./focus-page.tsx";
import { ParkedRoute, RestRoute } from "./focus-routes.ts";
import { MoonIcon } from "./icons.tsx";
import { useInFocus } from "./in-focus.ts";
import { toSide } from "./mailbox.ts";
import { SidePane } from "./pane-spot.ts";
import { textOf } from "./parts.ts";
import { RoundLine } from "./pomodoro.tsx";
import { useNoted } from "./standings.ts";

interface MeanwhileProps {
	readonly session: SessionId;
	readonly isRunning: boolean;
}

/** Nothing without a focus and without a note about `session`. */
export function Meanwhile({ session, isRunning }: MeanwhileProps): ReactNode {
	const [here] = useFocus();
	const parking = useParking();
	const left = useTimeLeft(here);
	const isRoundOver = here?.pomodoro !== undefined && left?.minutes === 0;

	if (here === undefined) {
		return parking?.parked.some((each) => each.session === session) === true ? (
			<ParkedHere session={session} />
		) : null;
	}

	return here.focus.sessions.includes(session) ? (
		<>
			<RoundLine here={here} />
			{isRunning ? null : <First session={session} />}
			{isRoundOver ? null : <While isRunning={isRunning} session={session} />}
		</>
	) : (
		<Elsewhere here={here} session={session} />
	);
}

function While({ session, isRunning }: MeanwhileProps): ReactNode {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const side = useSessionSide();
	const count = useParking()?.parked.length ?? 0;

	const rest = (
		<Button
			data-rest-now=""
			density="compact"
			hierarchy="tertiary"
			iconStart={<MoonIcon />}
			onClick={() => {
				openModalRoute(RestRoute);
			}}
		>
			{t("rest")}
		</Button>
	);

	if (narrow) {
		return !isRunning && count === 0 ? null : (
			<div className={styles["meanwhile"]} data-meanwhile="">
				{isRunning ? rest : null}
				{count === 0 ? null : (
					<Button
						className={styles["atEnd"]}
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							openModalRoute(ParkedRoute);
						}}
					>
						{t("parked", count)}
					</Button>
				)}
			</div>
		);
	}

	return isRunning ? (
		<div className={styles["meanwhile"]} data-meanwhile="">
			<span>{t("meanwhile")}</span>
			<Button
				density="compact"
				hierarchy="tertiary"
				iconStart={<DraftIcon />}
				onClick={() => side?.open(ChangesPaneToken)}
			>
				{t("readChanges")}
			</Button>
			<Button
				density="compact"
				hierarchy="tertiary"
				iconStart={<ChatBubbleIcon />}
				onClick={() => {
					toSide.give(session, {});
					side?.open(SidePane, "new");
				}}
			>
				{t("askOnTheSide")}
			</Button>
			{rest}
		</div>
	) : null;
}

/** In a session where nothing was said yet: its message box starts with the goal. */
function First({ session }: Pick<MeanwhileProps, "session">): ReactNode {
	const { t } = useMessages(messages);
	const row = useSessions()?.find((each) => idOfRow(each) === session);

	return row === undefined || !hasNothing(row) ? null : (
		<div className={styles["first"]} data-first="">
			<b>{t("whatFirst")}</b>
			<span>{t("goalCanBeFirst")}</span>
		</div>
	);
}

function Elsewhere({ session, here }: Pick<MeanwhileProps, "session"> & { readonly here: FocusHere }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { inFocus, most, isFull, bring, pending, error } = useInFocus(here);
	const stands = useStands();
	const requests = useAsked();
	const [first] = here.focus.sessions;

	return (
		<div className={styles["elsewhere"]} data-not-in-focus="">
			<span>{error ?? (isFull ? t("focusIsFull", most) : t("notInFocus", textOf(here.goal.parts)))}</span>
			{isFull ? (
				<Choose
					items={inFocus.map((row) => ({
						id: idOfRow(row),
						name: row.name,
						line: stands(
							row,
							requests.find(({ workspace }) => workspace === row.row),
						),
					}))}
					label={t("swapWith")}
					onChoose={(id) => void bring(session, id)}
				/>
			) : null}
			{first === undefined ? null : (
				<Button
					density="compact"
					hierarchy="primary"
					onClick={() => {
						links.open({ kind: "workspace", workspace: first });
					}}
				>
					{t("backToFocus")}
				</Button>
			)}
			{isFull ? null : (
				<Button density="compact" hierarchy="tertiary" onClick={() => void bring(session)} pending={pending}>
					{t("needThisToo")}
				</Button>
			)}
		</div>
	);
}

function ParkedHere({ session }: Pick<MeanwhileProps, "session">): ReactNode {
	const { t } = useMessages(messages);
	const parking = useParking();
	const acting = useAction();
	const note = parking?.parked.find((each) => each.session === session);
	const isWriting = useNoted()[session] === undefined;
	const row = useSessions()?.find((each) => idOfRow(each) === session);
	const asks = useAsked().find(({ workspace }) => workspace === row?.row);
	const stands = useStands();

	return parking === undefined || note === undefined ? null : (
		<div className={styles["here"]} data-parked-here="">
			<NotePaper
				name={t("youParkedThis")}
				onWords={(words) => void acting.run(async (context) => parking.send.say({ session, words }, context))}
				standing={note.standing}
				session={session}
				stands={isWriting ? t("writingStanding") : stands(row, asks)}
				words={note.words}
			>
				<InkButton
					onClick={() => void acting.run(async (context) => parking.send.take({ sessions: [session] }, context))}
				>
					{t("gotIt")}
				</InkButton>
			</NotePaper>
		</div>
	);
}
