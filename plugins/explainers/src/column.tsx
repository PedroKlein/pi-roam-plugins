// The explainer itself: its parts under each other, and beside them a list that says where one is.
import { useAction, useEvents, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { schemeOf } from "../artifacts/dress.ts";
import type { Style } from "../artifacts/looks.ts";
import { type Draft, Following, type Room } from "../artifacts/web.tsx";
import { type Changed, Checking, type ExplainerId } from "../contract.ts";
import { messages } from "../messages.ts";
import { Block } from "./block.tsx";
import styles from "./column.module.css";
import type { HeldExplainer } from "./piece-frame.tsx";
import { inOrder, newIn, under } from "./pieces.ts";

const NOTHING = [] as const;
const AGAIN_MS = 2000;

export interface ColumnProps {
	readonly held: HeldExplainer;
	readonly room: Room;
	readonly style: Style;
	readonly isOther?: boolean;
	/** A part to bring into view; another object asks again. */
	readonly target?: { readonly piece: string } | undefined;
	/** Whether the list of parts stands beside it. */
	readonly hasList?: boolean;
	readonly following?: string | undefined;
	readonly onStopFollowing?: () => void;
}

export function Column({
	held,
	room,
	style,
	isOther = false,
	target,
	hasList = false,
	following,
	onStopFollowing,
}: ColumnProps): ReactNode {
	const { t } = useMessages(messages);
	const scrolls = useRef<HTMLDivElement>(null);
	const [draft, setDraft] = useState<Draft>();
	const [lastOpen, setLastOpen] = useState(room.open);
	const { pieces } = held.data;
	const changed = useChanged(held, room);
	const { at, look } = useAt(scrolls, pieces.length);
	const followed = room.people.here.find(({ by }) => by.key === following)?.by;
	const scheme = schemeOf(style, isOther);

	if (room.open !== lastOpen) {
		setLastOpen(room.open);

		if (room.open !== undefined) {
			setDraft(undefined);
		}
	}

	const show = (piece: string): void => {
		scrolls.current?.querySelector(`[data-piece="${piece}"]`)?.scrollIntoView();
	};

	const bring = useEffectEvent(show);

	useEffect(() => {
		if (target !== undefined) {
			bring(target.piece);
		}
	}, [target]);

	useSeeing(room, at, followed?.key, show);

	// What somebody asked for opens where they are, so it comes into view by itself.
	const last = pieces.filter((piece) => piece.under !== null).toSorted((a, b) => b.madeRound - a.madeRound)[0];
	const [known] = useState(() => new Set(pieces.map(({ id }) => id)));

	useEffect(() => {
		if (last !== undefined && !known.has(last.id)) {
			known.add(last.id);
			bringBelow(scrolls.current, last.id);
		}
	}, [last, known]);

	if (pieces.length === 0) {
		return (
			<div className={styles["empty"]}>
				<strong>{t("nothingYet")}</strong>
				{t("nothingYetAbout")}
			</div>
		);
	}

	return (
		<div className={styles["body"]}>
			{hasList ? (
				<List
					at={at}
					held={held}
					onChoose={(piece) => {
						onStopFollowing?.();
						show(piece);
					}}
				/>
			) : null}
			<div
				className={styles["scrolls"]}
				data-column=""
				onScroll={look}
				ref={scrolls}
				style={{ colorScheme: scheme, background: groundOf(style, scheme) }}
			>
				<div className={styles["column"]}>
					{under(pieces).map((piece) => (
						<Block
							changed={changed}
							draft={draft}
							held={held}
							isOther={isOther}
							key={piece.id}
							onDraft={setDraft}
							piece={piece}
							room={room}
							style={style}
						/>
					))}
				</div>
				{followed === undefined ? null : (
					<Following text={t("following", followed.name)} who={followed}>
						<button onClick={onStopFollowing} type="button">
							{t("stop")}
						</button>
					</Following>
				)}
			</div>
		</div>
	);
}

function List({
	held,
	at,
	onChoose,
}: {
	readonly held: HeldExplainer;
	readonly at: string | undefined;
	readonly onChoose: (piece: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { pieces } = held.data;
	const added = newIn(pieces);
	const numbers = new Map(under(pieces).map(({ id }, index) => [id, index + 1]));

	return (
		<nav aria-label={t("contents")} className={styles["list"]}>
			<ol>
				{inOrder(pieces).map(({ piece, depth }) => (
					<li key={piece.id} style={{ paddingInlineStart: depth * 18 }}>
						<button
							aria-current={piece.id === at ? "true" : undefined}
							onClick={() => {
								onChoose(piece.id);
							}}
							type="button"
						>
							<span>{numbers.get(piece.id)}</span>
							{piece.title}
							{added.includes(piece) ? <em>{t("isNew")}</em> : null}
						</button>
					</li>
				))}
			</ol>
		</nav>
	);
}

/** Brings an answer into view, with what it is about still above it. */
function bringBelow(column: HTMLElement | null, piece: string): void {
	const block = column?.querySelector(`[data-piece="${piece}"]`);

	if (!column || !block) {
		return;
	}

	const from = block.getBoundingClientRect().top - column.getBoundingClientRect().top;

	if (from < 0 || from > 0.6 * column.clientHeight) {
		column.scrollBy({ top: from - 0.45 * column.clientHeight });
	}
}

/** What the look calls the ground of a page, so that nothing shows where one part ends and the next begins. */
function groundOf({ look, tuned }: Style, scheme: "light" | "dark"): string | undefined {
	const canvas = look?.tokens.find(({ name }) => name === "canvas");
	const own = tuned.find(({ name }) => name === "canvas")?.value ?? canvas?.value;
	const value = scheme === "dark" ? (canvas?.dark ?? own) : own;

	return value?.startsWith("#") === true ? value : undefined;
}

/** The part one reads: the last that begins above the upper third of what one sees. */
function useAt(
	scrolls: RefObject<HTMLDivElement | null>,
	count: number,
): { readonly at: string | undefined; readonly look: () => void } {
	const [at, setAt] = useState<string>();

	const look = (): void => {
		const box = scrolls.current?.getBoundingClientRect();
		const blocks = [...(scrolls.current?.querySelectorAll<HTMLElement>("[data-piece]") ?? [])];
		const line = (box?.top ?? 0) + (box?.height ?? 0) / 3;
		const passed = blocks.findLast((block) => block.getBoundingClientRect().top <= line);
		setAt((passed ?? blocks[0])?.dataset["piece"]);
	};

	const first = useEffectEvent(look);

	// biome-ignore lint/correctness/useExhaustiveDependencies: another part may be the one there.
	useEffect(() => {
		const drawn = requestAnimationFrame(() => {
			first();
		});

		return () => {
			cancelAnimationFrame(drawn);
		};
	}, [count]);

	return { at, look };
}

/** Tells the others which part one reads, and goes where the one followed goes. */
function useSeeing(
	{ people, talk, move }: Room,
	at: string | undefined,
	following: string | undefined,
	show: (piece: string) => void,
): void {
	const tell = useEffectEvent(() => {
		if (at !== undefined) {
			move({ kind: "sees", page: at, area: { x: 0, y: 0, w: 1, h: 1 } });
		}
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: another part is what to tell.
	useEffect(() => {
		if (!people.isShared) {
			return undefined;
		}

		tell();

		const again = setInterval(() => {
			tell();
		}, AGAIN_MS);

		return () => {
			clearInterval(again);
		};
	}, [people.isShared, at]);

	useEvents(talk.can.read?.motion, ({ value: { key, moving } }) => {
		if (key === following && moving.kind === "sees" && moving.page !== at) {
			show(moving.page);
		}
	});
}

/** What parts rest on that changed since, as the machine the session works on has them now. */
function useChanged({ data: { pieces, recordings } }: HeldExplainer, { session, artifact }: Room): readonly Changed[] {
	const checking = useHeld(Checking, session && { session }, NOTHING);
	const action = useAction();
	const [changed, setChanged] = useState<readonly Changed[]>([]);
	const read = checking.kind === "ready" ? checking.held.can.read : undefined;

	const rests = [
		...pieces.flatMap(({ id, sources }) => sources.map((source) => `${id} ${String(source.at)}`)),
		...pieces.flatMap((piece) => piece.recordings.map((id) => `${piece.id} ${id}`)),
		...recordings.map(({ id, version }) => `${id} ${String(version)}`),
	].join();

	const check = useEffectEvent(async () =>
		read === undefined || rests === ""
			? undefined
			: action.overlap(async (context) => read.changed({ explainer: artifact as ExplainerId }, context)),
	);

	const isReady = read !== undefined;

	// biome-ignore lint/correctness/useExhaustiveDependencies: it rests on something else now.
	useEffect(() => {
		void check().then((found) => {
			if (found?.kind === "done") {
				setChanged(found.value);
			}
		});
	}, [isReady, rests]);

	return changed;
}
