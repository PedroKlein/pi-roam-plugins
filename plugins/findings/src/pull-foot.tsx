// The end of a pull request's list: what goes to the code and what goes to GitHub, and the button that sends it.
import { Button } from "@earendil-works/elanor-react";
import { CheckIcon } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import styles from "./findings.module.css";
import { Quiet } from "./parts.tsx";
import { toFix, toPost, toSay, undecided } from "./review.ts";
import type { PaneProps } from "./row.tsx";
import { useWords } from "./words.ts";

export function PullFoot({ held, acts }: PaneProps): ReactNode {
	const t = useWords();
	const [approve, setApprove] = useState(false);
	const { review, memory } = held.data;
	const decide = held.can.decide;
	const isTheirs = review.pull?.mine === false;
	const fixes = toFix(review, memory.rules).length;
	const said = toSay(review, memory.rules).length;
	const unsaid = undecided(review, memory.rules).length;
	const late = toPost(review).length;

	if (decide === undefined) {
		return null;
	}

	if (late > 0) {
		return (
			<footer className={styles["foot"]}>
				<b className={styles["grow"]}>{t("repliesWait", late)}</b>
				<Button
					data-findings-send=""
					hierarchy="tertiary"
					onClick={() => {
						acts.run(async (context) => decide.send({}, context));
					}}
					pending={acts.pending}
				>
					{t("sendNow")}
				</Button>
			</footer>
		);
	}

	const goes = (): string => {
		if (unsaid > 0) {
			return t("chooseFirst", unsaid);
		}

		if (isTheirs && said > 0) {
			return t("post", said, approve);
		}

		if (isTheirs && approve) {
			return t("approveOnly");
		}

		return fixes + said === 0 ? t("leaveAll") : t("fixAndReply", fixes, said);
	};

	return (
		<footer className={styles["foot"]}>
			<div className={styles["footWords"]}>
				<b>{isTheirs ? t("commentCount", said) : t("fixesReplies", fixes, said)}</b>
				{isTheirs ? <Quiet>{t("nothingPosted")}</Quiet> : null}
				{isTheirs || said === 0 ? null : <Quiet>{t(fixes === 0 ? "repliesNow" : "repliesLater")}</Quiet>}
			</div>
			{isTheirs ? (
				<Button
					aria-pressed={approve}
					data-findings-approve=""
					hierarchy="tertiary"
					onClick={() => {
						setApprove(!approve);
					}}
				>
					{approve ? <CheckIcon /> : null}
					{t("approveToo")}
				</Button>
			) : null}
			<Button
				data-findings-go=""
				disabled={unsaid > 0}
				onClick={() => {
					acts.settle(decide, review, approve);
				}}
				pending={acts.pending}
			>
				{goes()}
			</Button>
		</footer>
	);
}
