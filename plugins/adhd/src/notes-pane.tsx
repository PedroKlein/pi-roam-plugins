// The Notes tab: every message kept for later, in order, and every note to oneself.
import { Button, TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { Count, NoteMenu, Sticky, useSendNote } from "./note-acts.tsx";
import styles from "./notes.module.css";
import { type NotesHere, useNotesHere } from "./notes-here.ts";
import { textOf } from "./parts.ts";

/** The Notes tab. */
export function NotesTab({ session }: SidePartProps<undefined>): ReactNode {
	const { t } = useMessages(messages);
	const here = useNotesHere(session);
	const main = useMainConversation(session);

	if (here === undefined || main.kind !== "ready") {
		return null;
	}

	const { later, mine } = here;

	return (
		<div className={styles["pane"]} data-notes="">
			<div className={styles["lists"]}>
				<h2>
					{t("nextMessages")} <Count of="pi">{later.length}</Count>
				</h2>
				{later.length === 0 ? <p className={styles["quiet"]}>{t("noNext")}</p> : null}
				<Next here={here} main={main.main} session={session} />
				<h2>
					{t("forMe")} <Count of="me">{mine.length}</Count>
				</h2>
				{mine.length === 0 ? <p className={styles["quiet"]}>{t("noMine")}</p> : null}
				<div className={styles["wall"]}>
					{mine.map((note) => (
						<Sticky here={here} key={note.id} note={note} session={session} />
					))}
				</div>
			</div>
			<WriteNote here={here} />
		</div>
	);
}

function Next(props: {
	readonly here: NotesHere;
	readonly main: ConversationKey;
	readonly session: SessionId;
}): ReactNode {
	const { here, main, session } = props;
	const { t } = useMessages(messages);
	const sending = useSendNote(session, main, here);

	return (
		<>
			<ErrorLine text={sending.error} />
			<ol className={styles["path"]}>
				{here.later.map((note) => (
					<li data-note="pi" key={note.id}>
						<p>{textOf(note.parts)}</p>
						<span className={styles["pathFoot"]}>
							<span className={styles["quiet"]}>
								{t("kept")} <TimeAgo at={note.keptAt} />
							</span>
							<span className={styles["acts"]}>
								<Button
									density="compact"
									hierarchy="tertiary"
									onClick={() => {
										sending.run(note);
									}}
									pending={sending.pending}
								>
									{t("send")}
								</Button>
								<NoteMenu here={here} note={note} session={session} />
							</span>
						</span>
					</li>
				))}
			</ol>
		</>
	);
}

function WriteNote({ here }: { readonly here: NotesHere }): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const adding = useAction();

	const add = async () => {
		const done = await adding.run(async (context) => here.send.keep({ whom: "me", parts: [text.trim()] }, context));

		if (done.kind === "done") {
			setText("");
		}
	};

	return (
		<form
			className={styles["write"]}
			onSubmit={(event) => {
				event.preventDefault();
				void add();
			}}
		>
			<ErrorLine text={adding.error} />
			<div className={`${styles["paper"] ?? ""} ${styles["sheet"] ?? ""}`}>
				<TextArea
					aria-label={t("writeNote")}
					data-write-note=""
					onKeyDown={(event) => {
						if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
							event.preventDefault();
							event.currentTarget.form?.requestSubmit();
						}
					}}
					onValueChange={setText}
					placeholder={t("writeNote")}
					rows={2}
					value={text}
				/>
				<Button
					disabled={text.trim() === ""}
					density="compact"
					hierarchy="tertiary"
					pending={adding.pending}
					type="submit"
				>
					{t("add")}
				</Button>
			</div>
		</form>
	);
}
