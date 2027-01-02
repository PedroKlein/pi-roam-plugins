// What the list, the line and the pane share: how a pull request stands, and the one thing to do about it.
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import {
	CheckIcon,
	CloseIcon,
	EditIcon,
	ErrorLine,
	HistoryIcon,
	PersonIcon,
	TaskAltIcon,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import type { Pull } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./pulls.module.css";
import type { PullsHere } from "./pulls-here.ts";
import { needsYou, type Standing, standingOf } from "./standing.ts";

const ICONS: Readonly<Record<Standing, ComponentType>> = {
	failed: CloseIcon,
	conflicts: CloseIcon,
	changes: PersonIcon,
	comments: PersonIcon,
	ready: TaskAltIcon,
	fixing: HistoryIcon,
	running: HistoryIcon,
	draft: EditIcon,
	waiting: HistoryIcon,
	merged: CheckIcon,
};

export const placeOf = ({ repo, number }: Pick<Pull, "repo" | "number">): string =>
	`${repo.slice(repo.indexOf("/") + 1)} ${String(number)}`;

/** How a pull request stands, in words. */
export function useStanding(): (pull: Pull) => string {
	const { t, locale } = useMessages(messages);

	return (pull) => {
		const standing = standingOf(pull);

		switch (standing) {
			case "failed":
				return t("failed", pull.checks.failed.length);
			case "conflicts":
				return t("conflicts", pull.base);
			case "comments":
				return t("comments", pull.comments.length);
			case "waiting":
				return t(pull.review === "asked" ? "inReview" : "blocked");
			case "merged":
				return t("mergedWhen", dayOf(pull.mergedAt ?? 0, locale));
			case "changes":
			case "draft":
			case "fixing":
			case "ready":
			case "running":
				return t(standing);
		}
	};
}

/** How it stands, with its icon and what else is worth knowing. */
export function State({ pull }: { readonly pull: Pull }): ReactNode {
	const { t } = useMessages(messages);
	const words = useStanding();
	const standing = standingOf(pull);
	const Icon = ICONS[standing];

	return (
		<span className={styles["state"]} data-standing={standing} data-you={needsYou(pull)}>
			<span className={styles["stateWords"]}>
				<Icon />
				{words(pull)}
			</span>
			{standing === "ready" && pull.approvedBy !== "" ? <small>{t("approvedBy", pull.approvedBy)}</small> : null}
			{standing === "failed" && pull.tries > 0 ? <small>{t("tried", pull.tries)}</small> : null}
		</span>
	);
}

/** The one thing a person can do about it here; nothing where there is none. */
export function Next({ pull, act }: { readonly pull: Pull; readonly act: PullsHere["act"] }): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const { url, head } = pull;
	const standing = standingOf(pull);

	const canAsk = pull.session !== null && ["failed", "conflicts", "comments"].includes(standing);

	if (standing === "comments" && !canAsk) {
		return (
			<ButtonLink hierarchy="tertiary" href={pull.comments[0]?.url ?? url} target="_blank">
				{t("seeComments")}
			</ButtonLink>
		);
	}

	if (!canAsk && standing !== "ready") {
		return null;
	}

	const asks = standing === "comments" ? "goThrough" : "fix";
	const words = canAsk ? asks : "merge";

	return (
		<span className={styles["next"]}>
			<Button
				data-pull-next={canAsk ? "fix" : "merge"}
				hierarchy="primary"
				onClick={() =>
					void acting.run(async (context) =>
						canAsk ? act.fix({ url }, context) : act.merge({ url, head }, context),
					)
				}
				pending={acting.pending}
			>
				{t(words)}
			</Button>
			<ErrorLine text={acting.error} />
		</span>
	);
}

const DAY_MS = 86_400_000;
const WEEK = 7;

/** "today", "yesterday", "Monday" within a week, or the date. */
function dayOf(at: number, locale: string | undefined): string {
	const midnight = new Date().setHours(0, 0, 0, 0);
	const days = Math.ceil((midnight - at) / DAY_MS);

	if (days <= 1) {
		return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.max(days, 0), "day");
	}

	return new Intl.DateTimeFormat(locale, days < WEEK ? { weekday: "long" } : { day: "numeric", month: "long" }).format(
		at,
	);
}
