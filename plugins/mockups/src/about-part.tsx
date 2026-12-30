// The part of a screen a question is about, where the mockup itself isn't open.
import { type Held, useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type CSSProperties, type ReactNode, useState } from "react";
import type { Line } from "../artifacts/contract.ts";
import { useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { type ArtifactKind, type Box, boxOf, Ring } from "../artifacts/web.tsx";
import { type MockupId, MockupKind, type Screen } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./about-part.module.css";
import { sizeOn } from "./drawn.ts";
import { ScreenFrame } from "./screen-frame.tsx";

const READ = ["name", "screens"] as const;
const CROP = { w: 300, h: 250 } as const;
const LARGEST = 0.77;

export function AboutPart({ workspace, artifact, line, children }: ComponentProps<ArtifactKind["About"]>): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(MockupKind, workspace, artifact as MockupId, READ);
	const screen = hold.kind === "ready" ? hold.held.data.screens.find(({ id }) => id === line.on) : undefined;

	const look = useLook(workspace, artifact);

	return hold.kind !== "ready" || screen === undefined || look === undefined
		? null
		: children({
				name: hold.held.data.name,
				piece: screen.option ?? screen.title,
				whole: t("wholeScreen"),
				picture: <Crop held={hold.held} line={line} screen={screen} style={look.data.style} />,
			});
}

/** The screen around the part the question is about. */
function Crop({
	held,
	line,
	screen,
	style,
}: {
	readonly held: Held<(typeof MockupKind)["contract"], typeof READ>;
	readonly line: Line;
	readonly screen: Screen;
	readonly style: Style;
}): ReactNode {
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const [parts] = useState([line.part]);
	const { w, h } = sizeOn(screen, "session");
	const box = boxOf(line, { w, h }, boxes[0]);
	const k = Math.max(CROP.w / w, Math.min(LARGEST, (CROP.w - 24) / Math.max(1, box.w)));

	const shift = (from: number, size: number, whole: number, room: number): number =>
		Math.min(0, Math.max(room - whole * k, room / 2 - (from + size / 2) * k));

	const x = shift(box.x, box.w, w, CROP.w);
	const y = shift(box.y, box.h, h, CROP.h);

	return (
		<div className={styles["crop"]} style={{ inlineSize: CROP.w, blockSize: CROP.h }}>
			<div
				style={
					{
						inlineSize: w,
						blockSize: h,
						transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(k)})`,
						"--k": k,
						"--u": 1,
					} as CSSProperties
				}
			>
				<ScreenFrame
					held={held}
					onBoxes={setBoxes}
					parts={parts}
					screen={screen}
					stage="session"
					style={style}
					title={screen.title}
					version={screen.version}
				/>
				<Ring box={box} />
			</div>
		</div>
	);
}
