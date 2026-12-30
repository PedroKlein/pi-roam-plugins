// The slide a question is about, where the deck itself isn't open.
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ReactNode, useState } from "react";
import { useLook } from "../artifacts/drawing.tsx";
import { type ArtifactKind, type Box, boxOf, Ring } from "../artifacts/web.tsx";
import { type DeckId, DeckKind, SLIDE } from "../contract.ts";
import { messages } from "../messages.ts";
import { Paper } from "./slide-frame.tsx";

const READ = ["name", "slides"] as const;
const WIDTH = 440;

export function AboutPart({ workspace, artifact, line, children }: ComponentProps<ArtifactKind["About"]>): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(DeckKind, workspace, artifact as DeckId, READ);
	const look = useLook(workspace, artifact);
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const [parts] = useState([line.part]);

	if (hold.kind !== "ready" || look === undefined) {
		return null;
	}

	const { name, slides } = hold.held.data;
	const at = slides.findIndex(({ id }) => id === line.on);
	const slide = slides[at];

	return slide === undefined
		? null
		: children({
				name,
				piece: t("onSlide", at + 1),
				whole: t("wholeSlide"),
				picture: (
					<Paper
						held={hold.held}
						onBoxes={setBoxes}
						parts={parts}
						slide={slide}
						style={look.data.style}
						width={WIDTH}
					>
						<Ring box={boxOf(line, SLIDE, boxes[0])} />
					</Paper>
				),
			});
}
