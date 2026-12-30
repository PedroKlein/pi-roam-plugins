// A deck over the whole window: with its presenter, or by oneself.
import { ChevronLeftIcon, ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useEscape } from "../artifacts/escape.ts";
import type { Style } from "../artifacts/looks.ts";
import { Face, type Room } from "../artifacts/web.tsx";
import { messages } from "../messages.ts";
import { Commented } from "./commented.tsx";
import styles from "./dark.module.css";
import { type At, placeIn, useKeys, useSize, widthIn } from "./deck.ts";
import { CommentIcon, FullIcon } from "./icons.tsx";
import type { HeldDeck } from "./slide-frame.tsx";

export function Watch({
	held,
	style,
	isOther,
	room,
	at: own,
	onLeave,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther: boolean;
	readonly room: Room;
	readonly at: At;
	readonly onLeave: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { presenting } = held.data;
	const window = useRef<HTMLDialogElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const [isAround, setAround] = useState(false);
	const [isCommenting, setCommenting] = useState(false);
	const size = useSize(stage);
	const isFollowing = presenting !== null && !isAround;
	const at = isFollowing ? placeIn(own.slides, presenting.slide, own.go) : own;
	const { slide, slides, step } = at;

	const leave = (): void => {
		if (document.fullscreenElement !== null) {
			void document.exitFullscreen();
		}

		onLeave();
	};

	useEscape(leave);
	useKeys(step, !isFollowing);

	// biome-ignore lint/correctness/useExhaustiveDependencies: the button that changed it is gone, and the focus with it.
	useEffect(() => {
		window.current?.focus();
	}, [isFollowing]);

	if (slide === undefined) {
		return null;
	}

	return (
		<dialog
			aria-label={held.data.name}
			className={styles["window"]}
			data-watch={isFollowing ? "following" : "alone"}
			open
			ref={window}
			tabIndex={-1}
		>
			<div className={styles["stage"]} ref={stage}>
				<Commented
					held={held}
					isBare={!isCommenting}
					isCommenting={isCommenting}
					isOther={isOther}
					room={room}
					slide={slide}
					style={style}
					width={widthIn(size)}
				/>
			</div>
			<footer className={styles["bar"]}>
				{isFollowing ? (
					<>
						<Face people={room.people} who={presenting.by} />
						<strong>{t("isPresenting", presenting.by.name)}</strong>
					</>
				) : null}
				{presenting !== null && isAround ? <strong>{t("byYourself")}</strong> : null}
				<span className={styles["quiet"]}>{t("slideOf", at.at + 1, slides.length)}</span>
				<span className={styles["space"]} />
				{isFollowing ? (
					<button
						onClick={() => {
							own.go(slide.id);
							setAround(true);
						}}
						type="button"
					>
						{t("lookAround")}
					</button>
				) : (
					<>
						<button
							aria-label={t("previous")}
							disabled={at.at === 0}
							onClick={() => {
								step(-1);
							}}
							type="button"
						>
							<ChevronLeftIcon />
						</button>
						<button
							aria-label={t("next")}
							disabled={at.at === slides.length - 1}
							onClick={() => {
								step(1);
							}}
							type="button"
						>
							<ChevronRightIcon />
						</button>
					</>
				)}
				{presenting !== null && isAround ? (
					<button
						onClick={() => {
							setAround(false);
						}}
						type="button"
					>
						{t("backTo", presenting.by.name)}
					</button>
				) : null}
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
					aria-label={t("fullScreen")}
					onClick={() => {
						if (document.fullscreenElement === null) {
							void window.current?.requestFullscreen();
						} else {
							void document.exitFullscreen();
						}
					}}
					type="button"
				>
					<FullIcon />
					<span>{t("fullScreen")}</span>
				</button>
				<button onClick={leave} type="button">
					{t("leave")}
				</button>
			</footer>
		</dialog>
	);
}
