// A review that waits for a choice, in the Inbox: what is worth doing, with the same buttons as beside the chat.
import { Button } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	type Held,
	type RequestFormProps,
	useLinks,
	useThing,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { type ReviewId, ReviewKind } from "../contract.ts";
import { REVIEW_READ, useActs } from "./acts.ts";
import styles from "./findings.module.css";
import { headOf } from "./findings-card.tsx";
import { Quiet } from "./parts.tsx";
import { PullFoot } from "./pull-foot.tsx";
import { open, sum, toFix, undecided } from "./review.ts";
import { isMinor, OpenRow } from "./row.tsx";
import { useWords } from "./words.ts";

interface Input {
	readonly workspace: WorkspaceId;
	readonly review: ReviewId;
	readonly count: number;
	readonly worth: number;
}

type Props = RequestFormProps<Input, "done">;

const READ = ["name", ...REVIEW_READ] as const;

/** The row's words, as the review stands now. */
export function InboxTitle({ input }: { readonly input: Input }): ReactNode {
	const t = useWords();
	const hold = useThing(ReviewKind, input.workspace, input.review, REVIEW_READ);

	return hold.kind === "ready"
		? headOf(hold.held, hold.held.data.review.round, t)
		: t("worthFixing", input.count, input.worth);
}

export function InboxForm(props: Props): ReactNode {
	return props.canAnswer || props.refreshing ? <Asked {...props} /> : null;
}

function Asked(props: Props): ReactNode {
	const { input, workspace, request, pending } = props;
	const t = useWords();
	const hold = useThing(ReviewKind, workspace, input.review, ["review"]);

	if (hold.kind === "loading") {
		return null;
	}

	return hold.kind === "ready" && hold.held.data.review.waiting === request ? (
		<Waiting review={input.review} session={sessionOf(workspace)} />
	) : (
		<div className={styles["inbox"]} data-findings-over="">
			<p className={styles["words"]}>{t("notNeeded")}</p>
			<div>
				<Button hierarchy="secondary" onClick={() => void props.decline()} pending={pending}>
					{t("close")}
				</Button>
			</div>
		</div>
	);
}

interface OfReview {
	readonly review: ReviewId;
	readonly session: SessionId;
}

function Waiting({ review, session }: OfReview): ReactNode {
	const hold = useThing(ReviewKind, session, review, READ);

	return hold.kind === "ready" ? <Choosing held={hold.held} review={review} session={session} /> : null;
}

interface ChoosingProps extends OfReview {
	readonly held: Held<(typeof ReviewKind)["contract"], typeof READ>;
}

function Choosing({ held, review: id, session }: ChoosingProps): ReactNode {
	const t = useWords();
	const acts = useActs(session);
	const links = useLinks();
	const place = useWorkspace(session, ["info"]);
	const { review, memory } = held.data;
	const decide = held.can.decide;
	const waiting = open(review);
	const shown = waiting.filter((finding) => !isMinor(finding, memory) || finding.say !== undefined);
	const rest = waiting.filter((finding) => !shown.includes(finding));
	const fixes = toFix(review, memory.rules).length;
	const unsaid = undecided(review, memory.rules).length;

	const openReview = () => {
		links.open({ kind: "thing", workspace: session, thing: id });
	};

	const leave = () => {
		if (decide !== undefined) {
			acts.run(async (context) => {
				for (const finding of shown) {
					await decide.choose({ id: finding.id, choice: {} }, context);
				}

				await decide.finish({}, context);
			});
		}
	};

	return (
		<div className={styles["inbox"]} data-findings-inbox={id}>
			<Quiet>{t("reviewIn", held.data.name, place.kind === "ready" ? place.held.data.info.name : "")}</Quiet>
			<ul className={styles["rows"]}>
				{shown.map((finding) => (
					<OpenRow acts={acts} finding={finding} held={held} key={finding.id} openOne={openReview} />
				))}
			</ul>
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
			<div className={styles["inboxFoot"]}>
				<span className={styles["grow"]}>
					{rest.length === 0 ? null : (
						<Quiet>{t("leftLines", rest.length, sum(rest.map((finding) => finding.fixes[0]?.lines ?? 0)))}</Quiet>
					)}
				</span>
				<Button data-findings-none="" disabled={acts.pending} hierarchy="tertiary" onClick={leave}>
					{t("leaveEach")}
				</Button>
				<Button hierarchy="tertiary" onClick={openReview}>
					{t("seeAll")}
				</Button>
				{decide === undefined || review.pull !== undefined ? null : (
					<Button
						data-findings-go=""
						disabled={unsaid > 0 || fixes === 0}
						onClick={() => {
							acts.settle(decide, review);
						}}
						pending={acts.pending}
					>
						{unsaid > 0 ? t("chooseFirst", unsaid) : t(review.mode === "cut" ? "removeCount" : "fixCount", fixes)}
					</Button>
				)}
			</div>
			{review.pull === undefined ? null : <PullFoot acts={acts} held={held} />}
		</div>
	);
}
