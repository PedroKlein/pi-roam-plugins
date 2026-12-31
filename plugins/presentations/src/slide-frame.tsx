// A slide drawn with its deck's look, at any size.
import { type Held, useAction } from "@earendil-works/pi-roam/v1/web";
import type { CSSProperties, ReactNode, Ref } from "react";
import type { Part } from "../artifacts/contract.ts";
import { Frame, type FrameHandle } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import type { Box } from "../artifacts/web.tsx";
import { type DeckKind, SLIDE, type Slide } from "../contract.ts";
import { asSlide } from "./slide-css.ts";
import styles from "./slide-frame.module.css";

/** What a deck's page reads of it. */
export const DECK_READ = ["name", "slides", "busy", "presenting"] as const;

/** A deck as its page holds it. */
export type HeldDeck = Held<(typeof DeckKind)["contract"], typeof DECK_READ>;

export interface PaperProps {
	readonly held: Held<(typeof DeckKind)["contract"], readonly ["name"]>;
	readonly slide: Slide;
	readonly style: Style;
	readonly isOther?: boolean;
	/** How wide it shows; its height follows. */
	readonly width: number;
	readonly parts?: readonly Part[];
	readonly onBoxes?: (boxes: readonly (Box | null)[]) => void;
	readonly onDrawn?: () => void;
	/** Over the slide, in its own pixels. */
	readonly children?: ReactNode;
	readonly ref?: Ref<FrameHandle>;
}

export function Paper({ held, slide, style, isOther, width, onDrawn, children, ...frame }: PaperProps): ReactNode {
	const action = useAction(held);
	const { read, join } = held.can;
	const { id, version, madeRound, title } = slide;
	const k = width / SLIDE.w;

	return (
		<div className={styles["paper"]} style={{ width, height: SLIDE.h * k }}>
			<div style={{ width: SLIDE.w, height: SLIDE.h, transform: `scale(${String(k)})`, "--k": k } as CSSProperties}>
				<Frame
					{...frame}
					isOther={isOther ?? false}
					load={async () => {
						if (read === undefined) {
							return undefined;
						}

						const source = await action.overlap(async (context) => read.source({ slide: id, version }, context));

						return source.kind === "done" ? asSlide(source.value.html) : undefined;
					}}
					onDrawn={({ faults }) => {
						onDrawn?.();

						if (join !== undefined && faults.length > 0 && slide.faults.length === 0) {
							void action.overlap(async (context) =>
								join.faults({ slide: id, version, faults: [...faults] }, context),
							);
						}
					}}
					style={style}
					title={title}
					version={[id, version, madeRound].join(" ")}
				/>
				{children}
			</div>
		</div>
	);
}
