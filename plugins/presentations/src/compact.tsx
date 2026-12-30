// A deck where there is little room: on a phone, and in a tab beside the chat.
import { Button } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useRef, useState } from "react";
import type { Line } from "../artifacts/contract.ts";
import type { Style } from "../artifacts/looks.ts";
import type { Room } from "../artifacts/web.tsx";
import { messages } from "../messages.ts";
import { Commented } from "./commented.tsx";
import styles from "./compact.module.css";
import { type At, useSize } from "./deck.ts";
import { Empty } from "./empty.tsx";
import { useFollowing } from "./following.ts";
import { CommentIcon } from "./icons.tsx";
import { Notes } from "./notes.tsx";
import type { HeldDeck } from "./slide-frame.tsx";
import { Slides } from "./slides.tsx";

export function Compact({
	held,
	style,
	isOther = false,
	room,
	at,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther?: boolean;
	readonly room: Room;
	readonly at: At;
}): ReactNode {
	const { t } = useMessages(messages);
	const top = useRef<HTMLDivElement>(null);
	const [isCommenting, setCommenting] = useState(false);
	const { w } = useSize(top);
	const { comments, people, pi, open, setOpen } = room;
	const { slide } = at;
	const here = comments.filter(({ on, resolved }) => on === slide?.id && !resolved);
	const own = comments.filter((line) => isToSend(line, people.me)).map(({ id }) => id);
	useFollowing(room, slide?.id, undefined, at.go);

	if (slide === undefined) {
		return <Empty />;
	}

	return (
		<div className={styles["compact"]} data-compact="">
			<div className={styles["scrolls"]}>
				<div ref={top}>
					<Commented
						held={held}
						isCommenting={isCommenting}
						isOther={isOther}
						room={room}
						slide={slide}
						style={style}
						width={w}
					/>
				</div>
				<Slides as="foot" at={at} comments={comments} held={held} isOther={isOther} style={style} />
				<div className={styles["say"]}>
					<Notes slide={slide} />
				</div>
				{here.length === 0 ? null : (
					<section className={styles["comments"]}>
						<h2>{t("commentsHere")}</h2>
						<ul>
							{here.map(({ id, part, first, last, count }) => (
								<li key={id}>
									<button
										aria-pressed={open?.comment === id}
										onClick={() => {
											setOpen(open?.comment === id ? undefined : { comment: id });
											top.current?.scrollIntoView({ block: "nearest" });
										}}
										type="button"
									>
										<small>{part.name || t("wholeSlide")}</small>
										<span>
											<strong>{people.nameOf(first.by)}</strong> {first.text}
										</span>
										{count === 1 ? null : (
											<span className={styles["last"]}>
												<strong>{people.nameOf(last.by)}</strong> {last.text}
											</span>
										)}
									</button>
								</li>
							))}
						</ul>
					</section>
				)}
			</div>
			{held.can.join === undefined ? null : (
				<footer className={styles["foot"]}>
					<Button
						aria-pressed={isCommenting}
						className={styles["toggle"]}
						hierarchy="secondary"
						iconStart={<CommentIcon />}
						onClick={() => {
							setCommenting(!isCommenting);
						}}
					>
						{t("comment")}
					</Button>
					{own.length === 0 || pi === undefined ? null : (
						<Button
							disabled={pi.isPending}
							hierarchy="primary"
							onClick={() => {
								void pi.send(own);
							}}
						>
							{t("sendToPi", own.length)}
						</Button>
					)}
				</footer>
			)}
		</div>
	);
}

/** One's own comments that Pi hasn't all of yet and that wait for nobody. */
function isToSend({ first, heard, resolved, asks }: Line, me: string): boolean {
	return first.by.key === me && !heard && !resolved && asks.length === 0;
}
