// The line under the message box: where the session's newest review stands, until it is finished.
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { ChevronRightIcon, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { type ReviewId, ReviewKind } from "../contract.ts";
import { REVIEW_READ } from "./acts.ts";
import styles from "./findings.module.css";
import { standingOf } from "./findings-card.tsx";
import { FlagIcon } from "./icons.tsx";
import { useOpenReview } from "./parts.tsx";
import { useWords } from "./words.ts";

export function FindingsLine({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession conversation={conversation} session={session} />;
}

function InSession({
	session,
	conversation,
}: {
	readonly session: SessionId;
	readonly conversation: string | undefined;
}): ReactNode {
	const main = useMainConversation(session);
	const listed = useThings(session, { kind: ReviewKind });
	const row = listed.kind === "ready" ? listed.rows.findLast(({ from }) => from === null) : undefined;
	const review = row === undefined ? undefined : idOf(ReviewKind, row);

	return review !== undefined && main.kind === "ready" && main.main === conversation ? (
		<Line review={review} session={session} />
	) : null;
}

function Line({ session, review }: { readonly session: SessionId; readonly review: ReviewId }): ReactNode {
	const t = useWords();
	const openReview = useOpenReview(session, review);
	const hold = useThing(ReviewKind, session, review, REVIEW_READ);

	if (hold.kind !== "ready" || hold.held.data.review.done) {
		return null;
	}

	const { data } = hold.held;

	if (data.review.told && data.review.findings.length === 0) {
		return null;
	}

	const { said, lines } = standingOf(data, t);

	return (
		<button
			aria-label={t("openFindings")}
			className={styles["line"]}
			data-findings-line=""
			onClick={openReview}
			type="button"
		>
			<span aria-hidden="true" className={styles["flag"]}>
				<FlagIcon />
			</span>
			<span className={styles["grow"]}>{said}</span>
			{lines === undefined ? null : <span className={styles["lines"]}>{lines}</span>}
			<ChevronRightIcon />
		</button>
	);
}
