// A session's pull requests beside its chat: the checks, the open comments, and whether Pi fixes failed checks by itself.
import { ButtonLink, Switch } from "@earendil-works/elanor-react";
import { CloseIcon, ErrorLine, plugin, TaskAltIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useId } from "react";
import { type Pull, TRIES_MAX } from "../contract.ts";
import { messages } from "../messages.ts";
import { pullRequestsPlugin } from "../plugin.ts";
import { placeOf } from "./parts.tsx";
import styles from "./pulls.module.css";
import { type PullsHere, usePullsOf } from "./pulls-here.ts";

const COMMENTS_SHOWN = 10;

export const PullPane = plugin(pullRequestsPlugin.name).sidePart<undefined>("pull");

export function PullTab({ session }: SidePartProps<undefined>): ReactNode {
	const { t } = useMessages(messages);
	const own = usePullsOf(session);

	if (own === undefined) {
		return null;
	}

	return (
		<div className={styles["pane"]} data-pull-pane="">
			{own.pulls.length === 0 ? <p className={styles["quiet"]}>{t("noneHere")}</p> : null}
			{own.pulls.map((pull) => (
				<OnePull act={own.here.act} key={pull.url} pull={pull} />
			))}
		</div>
	);
}

function OnePull({ pull, act }: { readonly pull: Pull; readonly act: PullsHere["act"] }): ReactNode {
	const { t } = useMessages(messages);
	const { url, title, base, checks, comments } = pull;
	const { failed, passed, running } = checks;
	const all = failed.length + passed.length + running;

	return (
		<article>
			<header>
				<h2>{title}</h2>
				<a className={styles["quiet"]} href={url} rel="noreferrer" target="_blank">
					{t("into", placeOf(pull), base)}
				</a>
			</header>
			<section>
				<div className={styles["sectionHead"]}>
					<h3>{t("checks")}</h3>
					{failed.length === 0 ? null : <small>{t("checksFailed", failed.length, all)}</small>}
				</div>
				{all === 0 ? <p className={styles["quiet"]}>{t("noChecks")}</p> : null}
				<ul className={styles["rows"]}>
					{failed.map((check, at) => (
						<li data-check="failed" key={`${check.name} ${String(at)}`}>
							<CloseIcon />
							<div className={styles["words"]}>
								<a href={check.url === "" ? url : check.url} rel="noreferrer" target="_blank">
									{check.name}
								</a>
								<small>{check.about}</small>
							</div>
						</li>
					))}
					{passed.length === 0 ? null : (
						<li data-check="passed">
							<TaskAltIcon />
							<div className={styles["words"]}>
								<span>{passed.join(", ")}</span>
								<small>{t("passed")}</small>
							</div>
						</li>
					)}
				</ul>
				{running === 0 ? null : <p className={styles["quiet"]}>{t("stillRunning", running)}</p>}
			</section>
			{comments.length === 0 ? null : (
				<section>
					<div className={styles["sectionHead"]}>
						<h3>{t("commentsTitle")}</h3>
						<ButtonLink density="compact" hierarchy="tertiary" href={`${url}/files`} target="_blank">
							{t("openGitHub")}
						</ButtonLink>
					</div>
					<ul className={styles["rows"]}>
						{comments.slice(0, COMMENTS_SHOWN).map((comment) => (
							<li key={comment.url}>
								<div className={styles["words"]}>
									<span className={styles["sectionHead"]}>
										<b>{comment.by}</b>
										<a href={comment.url} rel="noreferrer" target="_blank">
											<small>{comment.where}</small>
										</a>
									</span>
									<p>{comment.text}</p>
								</div>
							</li>
						))}
					</ul>
					{comments.length > COMMENTS_SHOWN ? (
						<p className={styles["quiet"]}>{t("more", comments.length - COMMENTS_SHOWN)}</p>
					) : null}
				</section>
			)}
			{pull.mergedAt === null ? <Auto act={act} pull={pull} /> : null}
		</article>
	);
}

function Auto({ pull: { url, auto }, act }: { readonly pull: Pull; readonly act: PullsHere["act"] }): ReactNode {
	const { t } = useMessages(messages);
	const switching = useAction();
	const id = useId();

	return (
		<div className={styles["auto"]}>
			<div className={styles["words"]}>
				<span id={id}>{t("auto")}</span>
				<small>{t("autoHint", TRIES_MAX)}</small>
				<ErrorLine text={switching.error} />
			</div>
			<Switch.Root
				aria-labelledby={id}
				checked={auto}
				data-pull-auto=""
				disabled={switching.pending}
				onCheckedChange={(on) => void switching.run(async (context) => act.auto({ url, on }, context))}
			>
				<Switch.Thumb />
			</Switch.Root>
		</div>
	);
}
