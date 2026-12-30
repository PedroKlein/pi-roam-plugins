// A part on the page: what is said about it, a mark on what one points at, where it comes from, and below it the parts
// that say more.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useRef, useState } from "react";
import type { Style } from "../artifacts/looks.ts";
import {
	type Box,
	boxOf,
	Comment,
	type Draft,
	type FoundPart,
	NewComment,
	Pin,
	Ring,
	type Room,
} from "../artifacts/web.tsx";
import type { Changed, Piece } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./block.module.css";
import { AskIcon, CloseIcon } from "./icons.tsx";
import { type HeldExplainer, PieceFrame } from "./piece-frame.tsx";
import { under } from "./pieces.ts";
import { useSize } from "./size.ts";
import { Sources } from "./sources.tsx";

const WHOLE = { name: "", path: "", text: "" } as const;
const ASIDE = 326;
const GAP = 12;
const ASK = 36;
const SMALL = { w: 160, h: 72 };
/** So that the pointer gets from one to the other without leaving both. */
const TOUCH = 3;

export interface BlockProps {
	readonly held: HeldExplainer;
	readonly room: Room;
	readonly style: Style;
	readonly isOther: boolean;
	readonly changed: readonly Changed[];
	readonly draft: Draft | undefined;
	readonly onDraft: (draft: Draft | undefined) => void;
}

export function Block({ piece, ...all }: BlockProps & { readonly piece: Piece }): ReactNode {
	const { t } = useMessages(messages);
	const { held, room, style, isOther, changed, onDraft } = all;
	const { open, setOpen, talk, comments } = room;
	const paper = useRef<HTMLDivElement>(null);
	const { w, h } = useSize(paper);
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const [pointed, setPointed] = useState<FoundPart>();
	const [folded, setFolded] = useState<readonly string[]>([]);
	const draft = all.draft?.on === piece.id ? all.draft : undefined;
	const canAsk = talk.can.join !== undefined;
	const lines = comments.filter(({ id, on, resolved }) => on === piece.id && (!resolved || id === open?.comment));
	const more = under(held.data.pieces, piece.id);

	const placed = lines.map((line, at) => ({
		line,
		box: boxOf(line, { w, h }, boxes[at]),
		isGone: line.part.path !== "" && boxes[at] === null,
	}));

	const shown = placed.find(({ line }) => line.id === open?.comment);
	const ringed = shown?.box ?? draft?.box;

	const ask = (found: FoundPart): void => {
		setPointed(undefined);
		setOpen(undefined);
		onDraft({ ...found, on: piece.id, size: { w, h } });
	};

	const close = (): void => {
		onDraft(undefined);
	};

	return (
		<section aria-label={piece.title} className={styles["block"]} data-piece={piece.id}>
			<div
				className={styles["paper"]}
				onPointerLeave={() => {
					setPointed(undefined);
				}}
				ref={paper}
			>
				<PieceFrame
					held={held}
					isOther={isOther}
					isPressed
					onBoxes={setBoxes}
					onEscape={close}
					onPoint={(found) => {
						setPointed(found ?? undefined);
					}}
					parts={[...lines.map(({ part }) => part), ...more.map((each) => each.under?.at ?? WHOLE)]}
					piece={piece}
					style={style}
				/>
				{canAsk && draft === undefined ? (
					<button
						className={styles["ask"]}
						data-whole=""
						onClick={() => {
							ask({ part: WHOLE, box: { x: 0, y: 0, w, h } });
						}}
						type="button"
					>
						<AskIcon />
						<span>{t("ask")}</span>
					</button>
				) : null}
				{!canAsk || pointed === undefined || draft !== undefined ? null : (
					<>
						<Ring box={pointed.box} isHint />
						<button
							aria-label={t("askOf", pointed.part.name)}
							className={styles["ask"]}
							onClick={() => {
								ask(pointed);
							}}
							style={beside(pointed.box, w)}
							type="button"
						>
							<AskIcon />
						</button>
					</>
				)}
				{ringed === undefined ? null : <Ring box={ringed} />}
				{placed.map(({ line, box }) => (
					<Pin box={box} key={line.id} line={line} />
				))}
				{shown === undefined ? null : (
					<Below box={shown.box} key={shown.line.id} width={w}>
						<Comment isGone={shown.isGone} line={shown.line} />
					</Below>
				)}
				{draft === undefined ? null : (
					<Below box={draft.box} key={`${draft.part.path} ${draft.part.name}`} width={w}>
						<NewComment
							draft={draft}
							now={{
								action: t("explainThis"),
								hint: t("whatToKnow"),
								otherwise: t("explainThis"),
							}}
							onClose={close}
						/>
					</Below>
				)}
			</div>
			{more.map((each, at) => {
				const box = boxes[lines.length + at];
				const isFolded = folded.includes(each.id);
				const from = each.under?.at.path === "" || box === null || box === undefined ? 40 : box.x + box.w / 2;

				return (
					<div className={styles["more"]} data-folded={isFolded || undefined} key={each.id}>
						<i style={{ insetInlineStart: Math.max(20, Math.min(from, w - 20)) }} />
						<button
							aria-expanded={!isFolded}
							aria-label={t(isFolded ? "unfold" : "foldAway", each.title)}
							onClick={() => {
								setFolded(isFolded ? folded.filter((id) => id !== each.id) : [...folded, each.id]);
							}}
							type="button"
						>
							{isFolded ? each.title : <CloseIcon />}
						</button>
						{isFolded ? null : <Block {...all} piece={each} />}
					</div>
				);
			})}
			{lines
				.filter(({ heard, resolved, last }) => heard && !resolved && !last.by.agent)
				.map(({ id, part }) => (
					<output className={styles["busy"]} key={id}>
						{t("explaining", part.name === "" ? t("onPart", piece.title) : part.name)}
					</output>
				))}
			<Sources changed={changed.filter((each) => each.piece === piece.id)} held={held} piece={piece} room={room} />
		</section>
	);
}

/** On the corner of what one points at, or against it where it would hide something as small as a button. */
function beside({ x, y, w, h }: Box, width: number): { readonly left: number; readonly top: number } {
	const right = Math.min(x + w, width);

	if (w > SMALL.w || h > SMALL.h) {
		return { left: right - ASK / 2, top: Math.max(0, y - ASK / 2) };
	}

	return {
		left: Math.min(Math.max(0, x + Math.max(w - ASK, (w - ASK) / 2)), width - ASK),
		top: y + TOUCH < ASK ? y + h - TOUCH : y - ASK + TOUCH,
	};
}

/** Under what it is about, and never past the part's sides. */
function Below({
	box,
	width,
	children,
}: {
	readonly box: Box;
	readonly width: number;
	readonly children: ReactNode;
}): ReactNode {
	const w = Math.min(ASIDE, width);
	const isWhole = box.x === 0 && box.y === 0;

	return (
		<div
			className={styles["below"]}
			style={{
				left: isWhole ? width - w : Math.max(0, Math.min(box.x, width - w)),
				top: isWhole ? 40 : box.y + box.h + GAP,
				inlineSize: w,
			}}
		>
			{children}
		</div>
	);
}
