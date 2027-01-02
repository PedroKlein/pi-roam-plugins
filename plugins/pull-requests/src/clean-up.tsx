// What merged pull requests left behind: each session, its worktree and branch, and what stays because of what it holds.
import { Button, ButtonLink, Checkbox } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import type { Leftover } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./pulls.module.css";
import type { PullsHere } from "./pulls-here.ts";

const KEEPS = {
	working: "keepsWorking",
	changes: "keepsChanges",
	commits: "keepsCommits",
	shared: "keepsShared",
	another: "keepsAnother",
	elsewhere: "keepsElsewhere",
} as const;

interface CleanUpProps {
	readonly act: PullsHere["act"];
	readonly onClose: () => void;
}

export function CleanUp({ act, onClose }: CleanUpProps): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const looking = useAction();
	const cleaning = useAction();
	const [found, setFound] = useState<readonly Leftover[]>();
	const [left, setLeft] = useState<ReadonlySet<string>>(new Set());

	const look = useEffectEvent(async () => {
		const answer = await looking.run(async (context) => act.leftovers({}, context));

		return answer.kind === "done" ? answer.value : undefined;
	});

	useEffect(() => {
		void look().then(setFound);
	}, []);

	const going = (found ?? []).filter(({ url, keeps }) => keeps === "none" && !left.has(url));

	const goes = (worktree: string) =>
		worktree === "" ? t("onlySession") : t("worktree", worktree.split("/").slice(-2).join("/"));

	const clean = async () => {
		const done = await cleaning.run(async (context) => act.clean({ urls: going.map(({ url }) => url) }, context));

		if (done.kind === "done") {
			if (done.value.length === 0) {
				onClose();
			} else {
				setFound(done.value);
			}
		}
	};

	return (
		<SheetFrame onClose={onClose} title={found === undefined ? t("cleanUp") : t("cleanUpTitle", found.length)}>
			<div className={styles["cleanUp"]} data-cleaning={found === undefined ? "looking" : "found"}>
				<p className={styles["quiet"]}>
					{t(found === undefined && looking.error === undefined ? "looking" : "cleanUpHint")}
				</p>
				<ErrorLine text={looking.error} />
				<ul className={styles["rows"]}>
					{(found ?? []).map(({ url, title, session, worktree, keeps }) => (
						<li data-keeps={keeps} key={url}>
							<Checkbox.Root
								aria-label={title}
								checked={keeps === "none" && !left.has(url)}
								disabled={keeps !== "none" || cleaning.pending}
								onCheckedChange={(isOn) => {
									setLeft((now) => new Set(isOn ? [...now].filter((each) => each !== url) : [...now, url]));
								}}
							>
								<Checkbox.Indicator />
							</Checkbox.Root>
							<div className={styles["words"]}>
								<b>{title}</b>
								<small>{keeps === "none" ? goes(worktree) : t(KEEPS[keeps])}</small>
							</div>
							{keeps === "none" ? null : (
								<ButtonLink hierarchy="tertiary" href={links.href({ kind: "workspace", workspace: session })}>
									{t("open")}
								</ButtonLink>
							)}
						</li>
					))}
				</ul>
				<ErrorLine text={cleaning.error} />
				<div className={styles["acts"]}>
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
					<Button
						data-clean=""
						disabled={going.length === 0}
						hierarchy="primary"
						onClick={() => void clean()}
						pending={cleaning.pending}
					>
						{t("cleanUpCount", going.length)}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}
