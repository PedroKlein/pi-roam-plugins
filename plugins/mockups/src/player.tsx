// Presses through a page's screens as in the app itself: what carries `data-to` leads to that screen.
import { ChevronLeftIcon, ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Page } from "../contract.ts";
import { messages } from "../messages.ts";
import { sizeOn } from "./drawn.ts";
import { useEscape } from "./escape.ts";
import styles from "./player.module.css";
import { type HeldMockup, ScreenFrame } from "./screen-frame.tsx";

const ROOM = { w: 400, h: 80 } as const;

export function Player({
	held,
	page,
	onStop,
}: {
	readonly held: HeldMockup;
	readonly page: Page;
	readonly onStop: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { screens } = held.data;
	const here = screens.filter((screen) => screen.page === page.id);
	const [at, setAt] = useState<string>();
	const [room, setRoom] = useState({ w: 0, h: 0 });
	const player = useRef<HTMLDialogElement>(null);
	useEscape(onStop);

	const picked = here.find(({ id }) =>
		held.data.picks.some((pick) => pick.screen === id && pick.by.key === held.data.me),
	);

	const screen = screens.find(({ id }) => id === at) ?? picked ?? here[0];
	const index = here.findIndex(({ id }) => id === screen?.id);

	useEffect(() => {
		const element = player.current;

		if (element === null) {
			return undefined;
		}

		const watch = new ResizeObserver(() => {
			setRoom({ w: element.clientWidth, h: element.clientHeight });
		});

		watch.observe(element);
		element.focus();

		return () => {
			watch.disconnect();
		};
	}, []);

	if (screen === undefined) {
		return null;
	}

	const { w, h } = sizeOn(screen, "session");
	const k = Math.min(1, (room.w - Math.min(ROOM.w, room.w / 3)) / w, (room.h - ROOM.h) / h);

	const step = (by: number): void => {
		const next = here[(Math.max(0, index) + by + here.length) % here.length];
		setAt(next?.id);
	};

	return (
		<dialog
			aria-label={t("playing")}
			className={styles["player"]}
			data-player={screen.id}
			onKeyDown={(event) => {
				if (event.key === "ArrowRight") {
					step(1);
				} else if (event.key === "ArrowLeft") {
					step(-1);
				}
			}}
			open
			ref={player}
			tabIndex={-1}
		>
			<div className={styles["about"]}>
				<strong>{screen.title}</strong>
				<p>{t("playHint")}</p>
				<div className={styles["acts"]}>
					<button onClick={onStop} type="button">
						{t("stopPlaying")}
					</button>
					<button
						aria-label={t("previous")}
						onClick={() => {
							step(-1);
						}}
						type="button"
					>
						<ChevronLeftIcon />
					</button>
					<button
						aria-label={t("next")}
						onClick={() => {
							step(1);
						}}
						type="button"
					>
						<ChevronRightIcon />
					</button>
				</div>
			</div>
			<div className={styles["space"]} style={{ width: w * k, height: h * k }}>
				<div className={styles["paper"]} style={{ width: w, height: h, transform: `scale(${String(k)})` }}>
					<ScreenFrame
						held={held}
						isPressed
						onEscape={onStop}
						onGo={(to) => {
							if (screens.some(({ id }) => id === to)) {
								setAt(to);
							}
						}}
						screen={screen}
						stage="session"
						title={screen.title}
						version={screen.version}
					/>
				</div>
			</div>
		</dialog>
	);
}
