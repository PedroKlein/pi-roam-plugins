// The part a question is about, where the explainer itself isn't open.
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ReactNode, useRef, useState } from "react";
import { useLook } from "../artifacts/drawing.tsx";
import { type ArtifactKind, type Box, boxOf, Ring } from "../artifacts/web.tsx";
import { type ExplainerId, ExplainerKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { PieceFrame } from "./piece-frame.tsx";
import { useSize } from "./size.ts";

const READ = ["name", "pieces", "recordings"] as const;

export function AboutPart({ workspace, artifact, line, children }: ComponentProps<ArtifactKind["About"]>): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(ExplainerKind, workspace, artifact as ExplainerId, READ);
	const look = useLook(workspace, artifact);
	const paper = useRef<HTMLDivElement>(null);
	const size = useSize(paper);
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const [parts] = useState([line.part]);

	if (hold.kind !== "ready" || look === undefined) {
		return null;
	}

	const { name, pieces } = hold.held.data;
	const piece = pieces.find(({ id }) => id === line.on);

	return piece === undefined
		? null
		: children({
				name,
				piece: t("onPart", piece.title),
				whole: t("wholePart"),
				picture: (
					<div ref={paper} style={{ position: "relative", inlineSize: 440, maxInlineSize: "100%" }}>
						<PieceFrame held={hold.held} onBoxes={setBoxes} parts={parts} piece={piece} style={look.data.style} />
						<Ring box={boxOf(line, size, boxes[0])} />
					</div>
				),
			});
}
