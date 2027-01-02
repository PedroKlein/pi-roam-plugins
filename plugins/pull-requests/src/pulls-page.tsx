// The list: what needs the person first, then what waits for somebody else, then what was merged.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import {
	CloseIcon,
	plugin,
	SheetFrame,
	useLinks,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import type { Pull } from "../contract.ts";
import { messages } from "../messages.ts";
import { pullRequestsPlugin } from "../plugin.ts";
import { CleanUp } from "./clean-up.tsx";
import { Next, placeOf, State } from "./parts.tsx";
import styles from "./pulls.module.css";
import { type PullsHere, useLooking, usePulls } from "./pulls-here.ts";
import { needsYou } from "./standing.ts";

/** Where the list shows. */
export const PullsRoute = plugin(pullRequestsPlugin.name).modalRoute("list");

export function PullsPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const { ref } = useOverlayCommandScope();

	if (narrow) {
		return (
			<SheetFrame onClose={close} title={t("pullRequests")}>
				<List />
			</SheetFrame>
		);
	}

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport>
					<Modal.Popup className={styles["popup"]} ref={ref}>
						<header className={styles["head"]}>
							<Modal.Title>{t("pullRequests")}</Modal.Title>
							<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
								<CloseIcon />
							</Modal.Close>
						</header>
						<List />
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function List(): ReactNode {
	const { t } = useMessages(messages);
	const here = usePulls();
	useLooking(here?.act, true);
	const [isCleaning, setCleaning] = useState(false);

	if (here === undefined) {
		return null;
	}

	const { pulls, lookedAt, problem, act } = here;
	const open = pulls.filter(({ mergedAt }) => mergedAt === null);
	const merged = pulls.filter(({ mergedAt }) => mergedAt !== null);

	return (
		<div className={styles["page"]} data-pulls="">
			{problem === "" ? null : (
				<p className={styles["problem"]}>
					{t("cantAsk")} {problem}
				</p>
			)}
			{open.length > 0 || problem !== "" ? null : (
				<p className={styles["quiet"]}>{t(lookedAt === null ? "asking" : "nothing")}</p>
			)}
			<Section act={act} pulls={open.filter(needsYou)} title={t("needsYou")} />
			<Section act={act} pulls={open.filter((pull) => !needsYou(pull))} title={t("waiting")} />
			<Section act={act} pulls={merged} title={t("merged")}>
				<Button
					data-clean-up=""
					density="compact"
					hierarchy="secondary"
					onClick={() => {
						setCleaning(true);
					}}
				>
					{t("cleanUp")}
				</Button>
			</Section>
			{isCleaning ? (
				<CleanUp
					act={act}
					onClose={() => {
						setCleaning(false);
					}}
				/>
			) : null}
		</div>
	);
}

interface SectionProps {
	readonly title: string;
	readonly pulls: readonly Pull[];
	readonly act: PullsHere["act"];
	readonly children?: ReactNode;
}

function Section({ title, pulls, act, children }: SectionProps): ReactNode {
	return pulls.length === 0 ? null : (
		<section>
			<div className={styles["sectionHead"]}>
				<h2>{title}</h2>
				{children}
			</div>
			<ul className={styles["rows"]}>
				{pulls.map((pull) => (
					<Row act={act} key={pull.url} pull={pull} />
				))}
			</ul>
		</section>
	);
}

function Row({ pull, act }: { readonly pull: Pull; readonly act: PullsHere["act"] }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { url, title, session } = pull;
	const place = placeOf(pull);

	return (
		<li data-pull={pull.number}>
			<div className={styles["words"]}>
				{session === null ? (
					<a href={url} rel="noreferrer" target="_blank">
						{title}
					</a>
				) : (
					<a href={links.href({ kind: "workspace", workspace: session.id })}>{title}</a>
				)}
				<small>
					<a aria-label={t("onGitHub", place)} href={url} rel="noreferrer" target="_blank">
						{session === null ? place : t("from", place, session.name)}
					</a>
				</small>
			</div>
			<State pull={pull} />
			<Next act={act} pull={pull} />
		</li>
	);
}
