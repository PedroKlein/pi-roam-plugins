// The small view: a mockup in a tab beside the chat, with the options' picks below them.
import { Button } from "@earendil-works/elanor-react";
import type { ThingViewProps } from "@earendil-works/pi-roam/v1/web";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import type { MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { BuiltPage } from "./built-page.tsx";
import { createCamera } from "./camera.ts";
import { Canvas } from "./canvas.tsx";
import { CommentIcon, PlayIcon } from "./icons.tsx";
import { LargeView, largeRoute, PageTabs, shownOf, useHere } from "./large.tsx";
import { usePeople, WhoIsHere } from "./people.tsx";
import { Player } from "./player.tsx";
import type { MOCKUP_READ } from "./screen-frame.tsx";
import styles from "./small.module.css";
import { MockupSystem } from "./system-page.tsx";

export function SmallView({
	held,
	workspace,
	thing,
}: ThingViewProps<typeof MockupKind, typeof MOCKUP_READ>): ReactNode {
	const { t } = useMessages(messages);
	const people = usePeople(held);
	const tab = useHere({ workspace, mockup: thing }, held);
	const [camera] = useState(createCamera);
	const [chosen, setChosen] = useState<string>();
	const [isCommenting, setCommenting] = useState(false);
	const [isPlaying, setPlaying] = useState(false);
	const { pages } = held.data;
	const page = pages.find(({ id }) => id === chosen) ?? pages[0];
	const shown = shownOf(held, chosen);

	return (
		<div className={styles["small"]} data-mockup={thing}>
			<header className={styles["bar"]} data-pages={pages.length > 1 || undefined}>
				<PageTabs held={held} onChoose={setChosen} page={page} shown={shown} />
				<span className={styles["space"]} />
				<WhoIsHere
					onFollow={() => {
						openModalRoute(LargeView, largeRoute.format({ workspace, mockup: thing }));
					}}
					people={people}
				/>
				{held.can.join === undefined ? null : (
					<Button
						aria-label={t("comment")}
						aria-pressed={isCommenting}
						className={styles["toggle"]}
						hierarchy="secondary"
						iconStart={<CommentIcon />}
						onClick={() => {
							setCommenting(!isCommenting);
						}}
					>
						<span className={styles["word"]}>{t("comment")}</span>
					</Button>
				)}
				<Button
					aria-label={t("play")}
					hierarchy="secondary"
					iconStart={<PlayIcon />}
					onClick={() => {
						setPlaying(true);
					}}
				>
					<span className={styles["word"]}>{t("play")}</span>
				</Button>
				<Button
					hierarchy="primary"
					onClick={() => {
						openModalRoute(LargeView, largeRoute.format({ workspace, mockup: thing }));
					}}
				>
					{t("openLarge")}
				</Button>
			</header>
			{shown === "system" ? <MockupSystem held={held} isOther={false} session={workspace} /> : null}
			{shown === "built" ? <BuiltPage held={held} /> : null}
			<div className={styles["stage"]} hidden={shown !== "canvas"}>
				<Canvas
					camera={camera}
					held={held}
					isBefore={false}
					isNoting={false}
					isSmall
					key={page?.id}
					onNoted={() => undefined}
					page={page}
					people={people}
					tab={tab}
					tool={isCommenting ? "comment" : "move"}
				/>
			</div>
			{isPlaying && page !== undefined ? (
				<Player
					held={held}
					onStop={() => {
						setPlaying(false);
					}}
					page={page}
				/>
			) : null}
		</div>
	);
}
