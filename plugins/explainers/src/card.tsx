// An explainer in the conversation: the top of its first part, or of what a later round added, and the way into it.
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useRef } from "react";
import { useLook } from "../artifacts/drawing.tsx";
import { Card } from "../artifacts/web.tsx";
import { type ExplainerId, ExplainerKind } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./card.module.css";
import { ExplainerIcon } from "./icons.tsx";
import { openLarge } from "./large.tsx";
import { PieceFrame } from "./piece-frame.tsx";
import { inOrder } from "./pieces.ts";
import { useSize } from "./size.ts";
import { toldBy } from "./told.ts";

const READ = ["name", "pieces", "recordings", "cards"] as const;
const WIDTH = 760;
/** How much of a part shows, as a share of its width. */
const TALL = 0.4;

export function ExplainerCard({ call }: { readonly call: ItemCall }): ReactNode {
	const told = toldBy(call);

	return told === undefined ? null : <OfRound {...told} session={call.session} />;
}

function OfRound({
	session,
	explainer,
	round,
	card,
}: {
	readonly session: ItemCall["session"];
	readonly explainer: ExplainerId;
	readonly round: number;
	readonly card: string;
}): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(ExplainerKind, session, explainer, READ);
	const look = useLook(session, explainer);
	const paper = useRef<HTMLDivElement>(null);
	const { w } = useSize(paper);

	if (hold.kind !== "ready" || look === undefined) {
		return null;
	}

	const { held } = hold;
	const { name, pieces, cards } = held.data;
	const newest = cards.find((each) => each.round === round);

	if (newest !== undefined && newest.card !== card) {
		return null;
	}

	const all = inOrder(pieces).map(({ piece }) => piece);
	const changed = round > 1 ? all.filter((piece) => piece.round === round) : [];
	const added = changed.filter((piece) => piece.madeRound === round);
	const [first] = [...added, ...changed, ...all];
	const later = added.length > 0 ? t("partsNew", added.length) : t("partsChanged", changed.length);
	const recorded = all.filter((piece) => piece.recordings.length > 0).length;

	return (
		<div data-explainer-card={explainer}>
			<Card
				about={changed.length > 0 ? later : t("size", all.length, recorded)}
				icon={<ExplainerIcon />}
				name={name}
				onOpen={() => {
					openLarge(session, explainer);
				}}
			>
				<div className={styles["paper"]} hidden={first === undefined} ref={paper} style={{ blockSize: w * TALL }}>
					<div style={{ inlineSize: WIDTH, scale: String(w / WIDTH) }}>
						{first === undefined ? null : (
							<PieceFrame held={held} piece={{ ...first, under: null }} style={look.data.style} />
						)}
					</div>
				</div>
			</Card>
		</div>
	);
}
