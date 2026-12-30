// The deck's slides in small: beside the large one, below it, or all at once.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef } from "react";
import type { Line } from "../artifacts/contract.ts";
import type { Style } from "../artifacts/looks.ts";
import type { Slide } from "../contract.ts";
import { messages } from "../messages.ts";
import type { At } from "./deck.ts";
import { type HeldDeck, Paper } from "./slide-frame.tsx";
import styles from "./slides.module.css";

const WIDTH = { side: 140, foot: 80, all: 280 } as const;

export function Slides({
	held,
	style,
	isOther = false,
	comments,
	at,
	as,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther?: boolean;
	readonly comments: readonly Line[];
	readonly at: At;
	/** Beside the slide, at its foot, or in place of it. */
	readonly as: keyof typeof WIDTH;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<nav aria-label={t("slidesTab")} className={styles[as]}>
			<ol>
				{at.slides.map((slide, index) => (
					<Small
						{...{ held, style, isOther, slide, index }}
						comments={comments.filter(({ on, resolved }) => on === slide.id && !resolved).length}
						isHere={index === at.at}
						key={slide.id}
						onPress={() => {
							at.go(slide.id);
						}}
						width={WIDTH[as]}
					/>
				))}
			</ol>
		</nav>
	);
}

function Small({
	held,
	style,
	isOther,
	slide,
	index,
	comments,
	isHere,
	width,
	onPress,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther: boolean;
	readonly slide: Slide;
	readonly index: number;
	readonly comments: number;
	readonly isHere: boolean;
	readonly width: number;
	readonly onPress: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const button = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (isHere) {
			button.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
		}
	}, [isHere]);

	return (
		<li>
			<span className={styles["number"]}>{String(index + 1)}</span>
			<button
				aria-current={isHere ? "true" : undefined}
				aria-label={t("slideNamed", index + 1, slide.title)}
				data-small-slide={slide.id}
				onClick={onPress}
				ref={button}
				title={slide.title}
				type="button"
			>
				<Paper held={held} isOther={isOther} slide={slide} style={style} width={width} />
				{comments === 0 ? null : (
					<span aria-label={t("comments", comments)} className={styles["count"]} role="img">
						{String(comments)}
					</span>
				)}
			</button>
		</li>
	);
}
