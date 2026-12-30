// The slides at the side, the one shown, what to say on it, and the tools at its foot.
import { ChevronLeftIcon, ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useRef, useState } from "react";
import type { Style } from "../artifacts/looks.ts";
import { Following, type Room, Tools } from "../artifacts/web.tsx";
import { SLIDE } from "../contract.ts";
import { messages } from "../messages.ts";
import { Commented } from "./commented.tsx";
import { type At, useKeys, useSize, widthIn } from "./deck.ts";
import { Empty } from "./empty.tsx";
import { useFollowing } from "./following.ts";
import { CommentIcon, FullIcon, GridIcon } from "./icons.tsx";
import { Notes } from "./notes.tsx";
import type { HeldDeck } from "./slide-frame.tsx";
import { Slides } from "./slides.tsx";
import styles from "./stage.module.css";

/** What the notes and the tools need below the slide, at the least. */
const FOOT = 190;

export function Stage({
	held,
	style,
	isOther,
	isOn,
	room,
	at: here,
	following,
	onStopFollowing,
	onAlone,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther: boolean;
	/** Whether the keys move through the slides here. */
	readonly isOn: boolean;
	readonly room: Room;
	readonly at: At;
	readonly following: string | undefined;
	readonly onStopFollowing: () => void;
	/** Shows the deck over the whole window. */
	readonly onAlone: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const space = useRef<HTMLDivElement>(null);
	const [isCommenting, setCommenting] = useState(true);
	const [isAll, setAll] = useState(false);
	const { w, h } = useSize(space);
	const { people, comments } = room;
	const followed = people.here.find(({ by }) => by.key === following)?.by;

	const at: At = {
		...here,
		go: (slide) => {
			onStopFollowing();
			setAll(false);
			here.go(slide);
		},
		step: (by) => {
			onStopFollowing();
			here.step(by);
		},
	};

	const { slides, slide, step } = at;
	useFollowing(room, slide?.id, followed?.key, here.go);
	useKeys(step, isOn && !isAll);

	if (slide === undefined) {
		return <Empty />;
	}

	return (
		<>
			<Slides as="side" at={at} comments={comments} held={held} isOther={isOther} style={style} />
			<div className={styles["stage"]} data-stage="">
				<div className={styles["space"]} ref={space}>
					<Commented
						held={held}
						isCommenting={isCommenting}
						isOther={isOther}
						room={room}
						slide={slide}
						style={style}
						width={Math.max(SLIDE.w / 4, widthIn({ w, h: h - FOOT }))}
					/>
					<Notes slide={slide} />
				</div>
				{isAll ? <Slides as="all" at={at} comments={comments} held={held} isOther={isOther} style={style} /> : null}
				{followed === undefined ? null : (
					<Following text={t("following", followed.name)} who={followed}>
						<button onClick={onStopFollowing} type="button">
							{t("stop")}
						</button>
					</Following>
				)}
				<div className={styles["tools"]}>
					<Tools>
						<button
							aria-label={t("previous")}
							onClick={() => {
								step(-1);
							}}
							type="button"
						>
							<ChevronLeftIcon />
						</button>
						<b>{t("atOf", at.at + 1, slides.length)}</b>
						<button
							aria-label={t("next")}
							onClick={() => {
								step(1);
							}}
							type="button"
						>
							<ChevronRightIcon />
						</button>
						<i />
						{held.can.join === undefined ? null : (
							<button
								aria-label={t("comment")}
								aria-pressed={isCommenting}
								onClick={() => {
									setCommenting(!isCommenting);
								}}
								type="button"
							>
								<CommentIcon />
								<span>{t("comment")}</span>
							</button>
						)}
						<button
							aria-label={t("allSlides")}
							aria-pressed={isAll}
							onClick={() => {
								setAll(!isAll);
							}}
							type="button"
						>
							<GridIcon />
							<span>{t("allSlides")}</span>
						</button>
						<button aria-label={t("fullScreen")} onClick={onAlone} type="button">
							<FullIcon />
							<span>{t("fullScreen")}</span>
						</button>
					</Tools>
				</div>
			</div>
		</>
	);
}
