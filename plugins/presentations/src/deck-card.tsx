// A deck in the conversation: its first slide, the next ones small, and the ways into it.
import { Button } from "@earendil-works/elanor-react";
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useRef } from "react";
import { useLook } from "../artifacts/drawing.tsx";
import { type DeckId, DeckKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { useSize } from "./deck.ts";
import styles from "./deck-card.module.css";
import { PlayIcon } from "./icons.tsx";
import { openLarge } from "./large.tsx";
import { Paper } from "./slide-frame.tsx";
import { toldBy } from "./told.ts";

const READ = ["name", "minutes", "slides", "cards", "presenting"] as const;
const SMALL = { count: 5, gap: 10, edge: 10 } as const;

export function DeckCard({ call }: { readonly call: ItemCall }): ReactNode {
	const told = toldBy(call);

	return told === undefined ? null : <OfRound {...told} session={call.session} />;
}

function OfRound({
	session,
	deck,
	round,
	card,
}: {
	readonly session: ItemCall["session"];
	readonly deck: DeckId;
	readonly round: number;
	readonly card: string;
}): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(DeckKind, session, deck, READ);
	const look = useLook(session, deck);
	const paper = useRef<HTMLButtonElement>(null);
	const { w } = useSize(paper);

	if (hold.kind !== "ready" || look === undefined) {
		return null;
	}

	const { held } = hold;
	const { style } = look.data;
	const { name, slides, cards, minutes, presenting } = held.data;
	const newest = cards.find((each) => each.round === round);

	if (newest !== undefined && newest.card !== card) {
		return null;
	}

	const changed = round > 1 ? slides.filter((slide) => slide.round === round) : [];
	const [first, ...others] = changed.length > 0 ? changed : slides;
	const small = (w - 2 * SMALL.edge - (SMALL.count - 1) * SMALL.gap) / SMALL.count;

	const size = minutes === null ? t("slides", slides.length) : t("slidesFor", slides.length, minutes);

	return (
		<article aria-label={name} className={styles["card"]} data-deck-card={deck}>
			<button
				aria-label={t("openNamed", name)}
				className={styles["slides"]}
				hidden={first === undefined}
				onClick={() => {
					openLarge(session, deck);
				}}
				ref={paper}
				type="button"
			>
				{first === undefined ? null : <Paper held={held} slide={first} style={style} width={w} />}
				{others.length === 0 ? null : (
					<span className={styles["row"]}>
						{others.slice(0, SMALL.count).map((slide) => (
							<Paper held={held} key={slide.id} slide={slide} style={style} width={small} />
						))}
					</span>
				)}
			</button>
			<div className={styles["foot"]}>
				<div className={styles["words"]}>
					<strong>{name}</strong>
					<span>{changed.length > 0 ? t("slidesChanged", changed.length) : size}</span>
				</div>
				<div className={styles["ways"]}>
					{slides.length === 0 || held.can.join === undefined || presenting !== null ? null : (
						<Button
							hierarchy="secondary"
							iconStart={<PlayIcon />}
							onClick={() => {
								openLarge(session, deck, true);
							}}
						>
							{t("present")}
						</Button>
					)}
					<Button
						hierarchy="primary"
						onClick={() => {
							openLarge(session, deck);
						}}
					>
						{t("open")}
					</Button>
				</div>
			</div>
		</article>
	);
}
