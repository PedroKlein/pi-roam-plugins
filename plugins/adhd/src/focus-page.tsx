// What the pages of a focus are made of: the frame that covers everything, and the note about a parked session.

import { Modal } from "@earendil-works/elanor-react";
import { Question, type RequestView, type SelectionRow, type SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import type { Standing } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { type FocusHere, hasNothing, useTimeLeft } from "./focus-here.ts";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { type Noted, useNoted, writeAgain } from "./standings.ts";

/** A page over everything else, closed by Escape. */
export function FullPage(props: {
	readonly name: string;
	readonly close: () => void;
	readonly children: ReactNode;
}): ReactNode {
	const { name, close, children } = props;
	const { ref } = useOverlayCommandScope();

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Viewport className={styles["fullViewport"]}>
					<Modal.Popup className={styles["full"]} data-focus-page={name} ref={ref}>
						{children}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

/** The title of a page, the line under it, and what is at its end. */
export function PageHead(props: {
	readonly title: string;
	readonly line: string;
	readonly children: ReactNode;
}): ReactNode {
	const { title, line, children } = props;

	return (
		<header className={styles["pageHead"]}>
			<div>
				<Modal.Title>{title}</Modal.Title>
				<p>{line}</p>
			</div>
			{children}
		</header>
	);
}

/** What a session does now, for when no model told. */
export function useStands(): (row: SelectionRow | undefined, asks: RequestView | undefined) => string {
	const { t } = useMessages(messages);

	return (row, asks) => {
		if (asks !== undefined || row?.attention === "needs-you") {
			return t("piNeedsYou");
		}

		if (row === undefined) {
			return t("sessionGone");
		}

		if (hasNothing(row)) {
			return t("nothingYet");
		}

		return t(
			(
				{
					failed: "stoppedOnError",
					working: "stillWorking",
					unread: "finishedUnread",
					idle: "finishedRead",
				} as const
			)[markOf(row)],
		);
	};
}

/** Whether a request asks for a yes or no to something an agent wants to do. */
export function isApproval({ type }: RequestView): boolean {
	return type !== Question.name && type.includes("appro");
}

export interface NoteProps {
	readonly session: SessionId;
	readonly name: string;
	readonly standing: Standing | null;
	/** What the session does now, told in place of `standing`. */
	readonly stands: string;
	readonly words: string;
	readonly onWords: (words: string) => void;
}

/** The note about a parked session as a paper. */
export function NotePaper({ children, ...note }: NoteProps & { readonly children?: ReactNode }): ReactNode {
	const { t } = useMessages(messages);
	const { session, name, standing, stands, words } = note;
	const noted = useNoted().get(session);

	return (
		<article className={`${paper["paper"] ?? ""} ${styles["note"] ?? ""}`} data-parked-note="">
			<h2>{name}</h2>
			<dl>
				{standing === null ? null : (
					<div>
						<dt>{t("youWanted")}</dt>
						<dd>{standing.wanted}</dd>
					</div>
				)}
				<div>
					<dt>{t("nowIs")}</dt>
					<dd>
						{standing?.stands ?? stands}
						{standing === null && noted?.standing === null ? <NoNote noted={noted} session={session} /> : null}
					</dd>
				</div>
				<div data-words={words === "" ? "none" : ""}>
					{words === "" ? null : <dt>{t("yourWords")}</dt>}
					<dd>
						<Words {...note} />
					</dd>
				</div>
			</dl>
			{children === undefined ? null : <span className={styles["inkActs"]}>{children}</span>}
		</article>
	);
}

/** Says why no note tells of `session`, and tries once more. */
export function NoNote({ session, noted }: { readonly session: SessionId; readonly noted: Noted }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<small className={styles["noNote"]} data-no-note="">
			{t(noted.isReached ? "noNote" : "sessionSilent")}{" "}
			<InkButton
				onClick={() => {
					writeAgain(session);
				}}
			>
				{t("tryAgain")}
			</InkButton>
		</small>
	);
}

/** The person's own words for a session, saved when they leave the field. */
export function Words({ name, words, onWords }: Pick<NoteProps, "name" | "words" | "onWords">): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState(words);

	const save = () => {
		if (text.trim() !== words) {
			onWords(text.trim());
		}
	};

	return (
		<input
			aria-label={t("wordFor", name)}
			className={styles["words"]}
			data-own-words=""
			maxLength={1000}
			onBlur={save}
			onChange={(event) => {
				setText(event.currentTarget.value);
			}}
			onKeyDown={(event) => {
				if (event.key === "Enter" && !event.nativeEvent.isComposing) {
					event.preventDefault();
					event.currentTarget.blur();
				}
			}}
			placeholder={t("addWord")}
			value={text}
		/>
	);
}

/** A press written on a paper. */
export function InkButton(props: {
	readonly onClick: () => void;
	readonly disabled?: boolean;
	readonly children: ReactNode;
}): ReactNode {
	return <button className={styles["ink"]} type="button" {...props} />;
}

/** How long the focus still goes, or its round or break; `undefined` without an end. */
export function useTimeWords(here: FocusHere | undefined): string | undefined {
	const { t } = useMessages(messages);
	const left = useTimeLeft(here);
	const pomodoro = here?.pomodoro;

	if (left === undefined) {
		return undefined;
	}

	if (here?.clock.pausedAt !== undefined) {
		return t("pausedWith", t("minutesLeft", left.minutes));
	}

	if (pomodoro?.isBreak === true) {
		return left.minutes === 0 ? t("breakIsOver") : t("onBreak", left.minutes);
	}

	if (pomodoro !== undefined) {
		return `${t("roundOf", pomodoro.round)}, ${left.minutes === 0 ? t("timeForBreak") : t("minutesLeft", left.minutes)}`;
	}

	return left.minutes === 0 ? t("timeIsUp") : t("minutesLeft", left.minutes);
}

/** What the focus is about and how long it still goes. */
export function useFocusLine(here: FocusHere | undefined): string {
	const { t } = useMessages(messages);
	const time = useTimeWords(here);

	if (here === undefined) {
		return t("eachWithNote");
	}

	const on = t("youAreOn", textOf(here.goal.parts));

	return time === undefined ? `${on}.` : `${on}, ${time.charAt(0).toLowerCase()}${time.slice(1)}.`;
}
