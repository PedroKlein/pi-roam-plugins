// A part drawn with its explainer's look, as wide as its place and as high as its content.
import { type Held, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Part } from "../artifacts/contract.ts";
import { Frame } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import type { Box, FoundPart } from "../artifacts/web.tsx";
import type { ExplainerKind, Piece } from "../contract.ts";
import { drawingOf } from "./drawing.ts";
import styles from "./piece-frame.module.css";

/** Until it is drawn. */
const HEIGHT = 320;

/** What an explainer's page reads of it. */
export const EXPLAINER_READ = ["name", "pieces", "recordings"] as const;

/** An explainer as its page holds it. */
export type HeldExplainer = Held<(typeof ExplainerKind)["contract"], typeof EXPLAINER_READ>;

export function PieceFrame({
	held,
	piece,
	style,
	isOther = false,
	onDrawn,
	onEscape,
	...frame
}: {
	readonly held: Held<(typeof ExplainerKind)["contract"], readonly ["recordings"]>;
	readonly piece: Piece;
	readonly style: Style;
	readonly isOther?: boolean;
	readonly isPressed?: boolean;
	readonly parts?: readonly Part[];
	readonly onBoxes?: (boxes: readonly (Box | null)[]) => void;
	readonly onPoint?: (found: FoundPart | null) => void;
	readonly onDrawn?: () => void;
	readonly onEscape?: () => void;
}): ReactNode {
	const action = useAction(held);
	const [height, setHeight] = useState(HEIGHT);
	const { read, join } = held.can;
	const { id, version, madeRound, title } = piece;
	const recorded = held.data.recordings.filter((each) => piece.recordings.includes(each.id));

	return (
		<div className={styles["paper"]} style={{ height }}>
			<Frame
				{...frame}
				isOther={isOther}
				load={async () => {
					if (read === undefined) {
						return undefined;
					}

					const source = await action.overlap(async (context) => read.source({ piece: id, version }, context));

					return source.kind === "done" ? drawingOf(piece, source.value.html, source.value.recordings) : undefined;
				}}
				onDrawn={(drawn) => {
					setHeight(drawn.height);
					onDrawn?.();

					if (join !== undefined && drawn.faults.length > 0 && piece.faults.length === 0) {
						void action.overlap(async (context) =>
							join.faults({ piece: id, version, faults: [...drawn.faults] }, context),
						);
					}
				}}
				onHeight={setHeight}
				onKey={(key) => {
					if (key === "Escape") {
						onEscape?.();
					}
				}}
				style={style}
				title={title}
				version={[id, version, madeRound, ...recorded.map((each) => each.version)].join(" ")}
			/>
		</div>
	);
}
