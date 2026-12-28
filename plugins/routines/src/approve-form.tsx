// A run that waits for a yes, in the Inbox: what the step before said, and what a person can do about it.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, ButtonLink, Notice, TextArea } from "@earendil-works/elanor-react";
import { type RequestFormProps, useLinks } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Approval, Approving } from "../contract.ts";
import { Labelled } from "./labelled.tsx";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

export function ApproveForm(props: RequestFormProps<Approving, Approval>): ReactNode {
	const { input, canAnswer, refreshing, pending, failed, status, mine } = props;
	const t = useWords();
	const links = useLinks();
	const { from, said, session, routine, back } = input;
	const open = status === "open" && (canAnswer || refreshing);
	const comment = mine?.comment ?? props.draft?.comment ?? "";

	const answer = (how: Approval["how"]): void => {
		void props.answer({ how, comment: comment.trim() });
	};

	return (
		<div className={styles["form"]} data-routine-approve="">
			{said === "" ? null : (
				<div className={styles["asks"]}>
					<p className={styles["quiet"]}>{t("stepSaid", from)}</p>
					<div className={styles["report"]}>
						<Markdown text={said} />
					</div>
				</div>
			)}
			{open ? (
				<Labelled label={t("comment")}>
					{(id) => (
						<TextArea
							disabled={!canAnswer}
							id={id}
							maxLength={2000}
							onValueChange={(next) => {
								props.setDraft({ how: "on", comment: next });
							}}
							placeholder={t("commentHint")}
							rows={2}
							value={comment}
						/>
					)}
				</Labelled>
			) : null}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["actions"]}>
				{open ? (
					<>
						<Button
							data-routine-go-on=""
							disabled={!canAnswer}
							onClick={() => {
								answer("on");
							}}
							pending={pending}
						>
							{t("goOn")}
						</Button>
						{back === undefined ? null : (
							<Button
								data-routine-send-back=""
								disabled={!canAnswer || pending || comment.trim() === ""}
								hierarchy="secondary"
								onClick={() => {
									answer("back");
								}}
							>
								{t("sendBack", back)}
							</Button>
						)}
						<Button
							disabled={!canAnswer || pending}
							hierarchy="tertiary"
							onClick={() => {
								answer("stop");
							}}
						>
							{t("stopRun")}
						</Button>
					</>
				) : null}
				<ButtonLink hierarchy="tertiary" href={links.href({ kind: "workspace", workspace: session ?? routine })}>
					{session === null ? t("openIt") : t("openStep")}
				</ButtonLink>
			</div>
		</div>
	);
}
