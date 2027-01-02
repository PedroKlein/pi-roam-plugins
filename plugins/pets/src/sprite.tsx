// A moving picture of a pet in a mood, cheap enough to live on every page: one strip of frames that
// slides past a hole. The browser moves it without work for the page, which a moving background would cost at 60 a second.
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { type Frame, frameCount, frameSize, framesOf } from "./frames.ts";
import type { Mood, Pet } from "./pet.ts";
import styles from "./sprite.module.css";

const FRAME_MS: Record<Mood, number> = {
	calm: 200,
	walk: 110,
	hop: 110,
	work: 220,
	ask: 220,
	done: 130,
	failed: 200,
	read: 420,
	sleep: 420,
};

/** The row of a sheet that shows each mood; Codex pets have none for sleep. */
const SHEET_ROW: Record<Mood, number> = {
	calm: 0,
	walk: 1,
	done: 3,
	hop: 4,
	failed: 5,
	ask: 6,
	work: 7,
	read: 8,
	sleep: 0,
};

const SHEET_ROWS = 9;
const SHEET_COLUMNS = 8;
const SHEET_HIGH = 26;
const SHEET_WIDE = 24;

const strips = new WeakMap<Pet, Partial<Record<Mood, string>>>();

/** The size of `pet` on the page, drawn with `scale` pixels to each of its own. */
export function spriteSize(pet: Pet, scale: number): readonly [number, number] {
	const [width, height] = "sheet" in pet ? [SHEET_WIDE, SHEET_HIGH] : frameSize(pet);

	return [width * scale, height * scale];
}

/** How long `pet` takes to do `mood` once. */
export function cycleOf(pet: Pet, mood: Mood): number {
	return FRAME_MS[mood] * ("sheet" in pet ? Math.max(1, pet.frames[SHEET_ROW[mood]] ?? 1) : frameCount(mood));
}

export function Sprite(props: {
	readonly pet: Pet;
	readonly mood: Mood;
	readonly scale: number;
	/** Looks to the left. */
	readonly left?: boolean;
	/** What it is, for whoever doesn't see it; without, it is decoration. */
	readonly label?: string;
}): ReactNode {
	const { pet, mood, scale, left = false, label } = props;
	const [width, height] = spriteSize(pet, scale);

	const [image, frames, row, rows, columns] = useMemo(() => {
		if ("sheet" in pet) {
			const at = SHEET_ROW[mood];

			return [pet.sheet, Math.max(1, pet.frames[at] ?? 1), at, SHEET_ROWS, SHEET_COLUMNS];
		}

		const { url, count } = stripOf(pet, mood);

		return [url, count, 0, 1, count];
	}, [pet, mood]);

	const style: CSSProperties & Record<`--${string}`, string> = {
		inlineSize: width * columns,
		transformOrigin: `${String(width / 2)}px 0`,
		backgroundImage: `url("${image}")`,
		backgroundSize: `${String(width * columns)}px ${String(height * rows)}px`,
		backgroundPositionY: -row * height,
		"--end": `${String(-width * frames)}px`,
		animationDuration: `${String(FRAME_MS[mood] * frames)}ms`,
		animationTimingFunction: `steps(${String(frames)})`,
		...(left ? { scale: "-1 1" } : {}),
		...("sheet" in pet && pet.smooth ? { imageRendering: "auto" } : {}),
	};

	const named =
		label === undefined ? ({ "aria-hidden": true } as const) : ({ role: "img", "aria-label": label } as const);

	return (
		<div {...named} className={styles["sprite"]} key={mood} style={{ inlineSize: width, blockSize: height }}>
			<div className={styles["strip"]} data-mood={mood} style={style} />
		</div>
	);
}

function stripOf(pet: Exclude<Pet, { sheet: string }>, mood: Mood): { readonly url: string; readonly count: number } {
	const frames = framesOf(pet, mood);
	const known = strips.get(pet) ?? {};
	const url = known[mood] ?? painted(frames);
	strips.set(pet, { ...known, [mood]: url });

	return { url, count: frames.length };
}

function painted(frames: readonly Frame[]): string {
	const [{ width, height } = { width: 1, height: 1 }] = frames;
	const canvas = document.createElement("canvas");
	canvas.width = width * frames.length;
	canvas.height = height;
	const brush = canvas.getContext("2d");

	for (const [index, { pixels }] of frames.entries()) {
		for (const [at, colour] of pixels.entries()) {
			if (brush !== null && colour !== undefined) {
				brush.fillStyle = colour;
				brush.fillRect(index * width + (at % width), Math.floor(at / width), 1, 1);
			}
		}
	}

	return canvas.toDataURL("image/png");
}
