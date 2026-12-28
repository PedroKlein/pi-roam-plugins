// An agent's draft as a person answers it, the same in the conversation and in the Inbox.
import { Button, Notice } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import type { RequestFormProps } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Draft, DraftAnswer } from "../contract.ts";
import { valuesProblem } from "./blanks.ts";
import { FillFields } from "./blanks-field.tsx";
import { DraftFields } from "./draft-fields.tsx";
import { isWhole } from "./draft-sheet.tsx";
import { DraftView } from "./draft-view.tsx";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

/** What was changed so far: Pi Roam drops a form's draft when the page leaves it. Gone with a reload. */
const changes = new Map<RequestId, Draft>();

export function DraftForm(props: RequestFormProps<Draft, DraftAnswer>): ReactNode {
	const { request, input, canAnswer, refreshing, pending, failed, mine, status } = props;
	const t = useWords();
	const [editing, setEditing] = useState(false);
	const open = status === "open" && (canAnswer || refreshing);
	const draft = mine?.draft ?? props.draft?.draft ?? changes.get(request) ?? input;
	const ready = canAnswer && isWhole(draft);
	const problem = valuesProblem(draft.blanks, []);

	const change = (next: Draft): void => {
		changes.set(request, next);
		props.setDraft({ how: "on", draft: next });
	};

	const answer = (how: DraftAnswer["how"]): void => {
		void props.answer({ how, draft });
	};

	return (
		<div className={styles["form"]} data-routine-draft="">
			{input.routine === undefined ? null : <p className={styles["quiet"]}>{t("change")}</p>}
			{draft.name === input.name ? null : <b>{draft.name}</b>}
			{editing && open ? (
				<DraftFields draft={draft} onChange={change} />
			) : (
				<>
					{open ? (
						<FillFields
							blanks={draft.blanks}
							onChange={(blanks) => {
								change({ ...draft, blanks });
							}}
						/>
					) : null}
					<DraftView draft={draft} {...(open ? { runsAs: t("you") } : {})} />
				</>
			)}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			{open ? (
				<div className={styles["actions"]}>
					<Button
						data-routine-on=""
						disabled={!ready || (draft.starts.length > 0 && problem !== undefined)}
						onClick={() => {
							answer("on");
						}}
						pending={pending}
					>
						{t("turnOn")}
					</Button>
					<Button
						disabled={!ready || pending || problem !== undefined}
						hierarchy="secondary"
						onClick={() => {
							answer("once");
						}}
					>
						{t("tryOnce")}
					</Button>
					<Button
						data-routine-edit=""
						disabled={pending}
						hierarchy="tertiary"
						onClick={() => {
							setEditing(!editing);
						}}
					>
						{editing ? t("back") : t("edit")}
					</Button>
					<Button disabled={!canAnswer || pending} hierarchy="tertiary" onClick={() => void props.decline()}>
						{t("notNow")}
					</Button>
				</div>
			) : null}
			{open && problem !== undefined ? <p className={styles["quiet"]}>{problem}</p> : null}
			{mine === undefined || mine === null ? null : (
				<p className={styles["quiet"]}>{mine.how === "once" ? t("outcomeOnce") : t("outcomeOn")}</p>
			)}
		</div>
	);
}
