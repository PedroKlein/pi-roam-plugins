// Rest while Pi works: a calm page, a place for a stray thought, and a sound at the end.
import { Button, Modal } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { messages } from "../messages.ts";
import { chime } from "./chime.ts";
import styles from "./focus.module.css";
import { idOfRow, useAsked, useFocus, useSessions } from "./focus-here.ts";
import { FullPage } from "./focus-page.tsx";
import { useKeep } from "./keep.ts";
import paper from "./notes.module.css";

const RUNS = ["conversations"] as const;

/** Until the sessions in focus are done or need the person. */
export function RestPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const [here] = useFocus();
	const rows = useSessions();
	const requests = useAsked();
	const inFocus = rows?.filter((row) => here?.focus.sessions.includes(idOfRow(row)) === true);

	const asks = inFocus?.some(
		(row) => row.attention === "needs-you" || requests.some(({ workspace }) => workspace === row.row),
	);

	const working = inFocus?.find((row) => row.attention === "working");
	const unasked = working === undefined ? "done" : "works";
	const state = asks === true ? "asks" : unasked;
	const isKnown = inFocus !== undefined && here !== undefined;
	const hasWorked = useRef(false);

	useEffect(() => {
		if (!isKnown) {
			return;
		}

		if (state === "works") {
			hasWorked.current = true;
		} else if (hasWorked.current) {
			hasWorked.current = false;
			chime();
		}
	}, [state, isKnown]);

	return (
		<FullPage close={close} name="rest">
			<div className={styles["rest"]} data-rest={isKnown ? state : ""}>
				<WorkingMark className={styles["mark"] ?? ""} working={state === "works"} />
				<Modal.Title>
					{state === "works" && working !== undefined ? (
						<Does session={idOfRow(working)} />
					) : (
						t(state === "asks" ? "piNeedsYou" : "piIsDoneShort")
					)}
				</Modal.Title>
				<p>{t(state === "works" ? "lookAway" : "wheneverReady")}</p>
				<Mind />
				<Button hierarchy={state === "works" ? "secondary" : "primary"} onClick={close}>
					{t("backToChat")}
				</Button>
			</div>
		</FullPage>
	);
}

/** What Pi does in `session` right now. */
export function Does({ session }: { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const agent = useSessionAgent(session, RUNS);
	const main = useMainConversation(session);

	const run =
		agent.kind === "ready" && main.kind === "ready"
			? agent.held.data.conversations.rows.find(({ conversation }) => conversation === main.main)?.run
			: undefined;

	const step = run?.kind === "busy" ? run.work?.step : undefined;

	if (step?.kind === "tools" && step.names.includes("bash")) {
		return t("piRuns");
	}

	return t(step?.kind === "thinking" ? "piThinks" : "piWorks");
}

/** A place for a stray thought. */
export function Mind(): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const [isKept, setKept] = useState(false);
	const keep = useKeep(false);
	const keeping = useAction();

	return (
		<form
			className={`${paper["paper"] ?? ""} ${styles["mind"] ?? ""}`}
			onSubmit={(event) => {
				event.preventDefault();

				if (text.trim() !== "" && keep !== undefined && !keeping.pending) {
					void keeping
						.run(async (context) => keep(text.trim(), context))
						.then((done) => {
							if (done.kind === "done") {
								setText("");
								setKept(true);
							}
						});
				}
			}}
		>
			<label>
				<b>{t("onYourMind")}</b>
				<input
					data-mind=""
					maxLength={10_000}
					onChange={(event) => {
						setText(event.currentTarget.value);
						setKept(false);
					}}
					placeholder={t("letItGo")}
					value={text}
				/>
			</label>
			<ErrorLine text={keeping.error} />
			<output>{t(isKept ? "isOnDesk" : "putsOnDesk")}</output>
		</form>
	);
}
