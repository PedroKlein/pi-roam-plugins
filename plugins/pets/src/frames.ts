// Draws a described pet: every frame of every mood, as pixels. The page and the agents' preview use the same.
import { type Drawn, isEmpty, type Look, type Mood, type Part } from "./pet.ts";

/** Room around the pet for a jump, a letter and Zs. */
const PAD = { top: 11, side: 6, bottom: 1 } as const;

const COUNT: Record<Mood, number> = {
	calm: 12,
	walk: 8,
	hop: 6,
	work: 6,
	ask: 6,
	done: 8,
	failed: 8,
	read: 6,
	sleep: 6,
};

/** How far around its place an orbiting part goes. */
const ORBIT = { wide: 11, high: 5 } as const;

const JUMP = [0, -2, -5, -6, -4, -1] as const;
const PROP = { ink: "#2b2233", paper: "#fffdf5", seal: "#d64550", line: "#b9b2a3", metal: "#c9cfdb", edge: "#8a93a6" };
const SLEEPY = "#8d86a8";
const TEAR = "#6bb7e8";

/** One frame: a colour or nothing for each pixel, line by line. */
export interface Frame {
	readonly width: number;
	readonly height: number;
	readonly pixels: readonly (string | undefined)[];
}

/** How many frames show `mood`. */
export function frameCount(mood: Mood): number {
	return COUNT[mood];
}

/** The size of a frame of `pet`. */
export function frameSize({ size }: Drawn): readonly [number, number] {
	const [width = 1, height = 1] = size;

	return [width + PAD.side * 2, height + PAD.top + PAD.bottom];
}

/** Every frame of `pet` in `mood`, facing right. */
export function framesOf(pet: Drawn, mood: Mood): readonly Frame[] {
	return Array.from({ length: COUNT[mood] }, (_each, tick) => frameOf(pet, mood, tick));
}

class Canvas {
	readonly width: number;
	readonly height: number;
	readonly pixels: (string | undefined)[];

	constructor(width: number, height: number) {
		this.width = width;
		this.height = height;
		this.pixels = Array.from({ length: width * height });
	}

	at(x: number, y: number): string | undefined {
		return this.#has(x, y) ? this.pixels[y * this.width + x] : undefined;
	}

	set(x: number, y: number, colour: string | undefined): void {
		if (this.#has(x, y)) {
			this.pixels[y * this.width + x] = colour;
		}
	}

	fill(x: number, y: number, width: number, height: number, colour: string): void {
		for (let row = 0; row < height; row++) {
			for (let column = 0; column < width; column++) {
				this.set(x + column, y + row, colour);
			}
		}
	}

	#has(x: number, y: number): boolean {
		return x >= 0 && y >= 0 && x < this.width && y < this.height;
	}
}

function frameOf(pet: Drawn, mood: Mood, tick: number): Frame {
	const [width, height] = frameSize(pet);
	const drawn = new Canvas(width, height);
	const colours = new Map(pet.colours.map(({ key, hex }) => [key, hex]));
	const [bodyX, bodyY] = bodyShift(pet, mood, tick);

	for (const part of pet.parts) {
		for (const side of part.mirror === true ? ([0, 1] as const) : ([0] as const)) {
			drawPart({ canvas: drawn, pet, part, side, mood, tick, colours, bodyX, bodyY });
		}
	}

	const turned = pet.gait === "roll" && mood === "walk" ? rolled(drawn, pet, Math.floor(tick / 2) % 4) : drawn;
	const line = pet.outline === undefined ? undefined : colours.get(pet.outline);
	const whole = line === undefined ? turned : outlined(turned, line);

	if (pet.plain !== true) {
		drawProp(whole, mood, tick, bodyY);
	}

	return whole;
}

function bodyShift({ gait }: Drawn, mood: Mood, tick: number): readonly [number, number] {
	const rest = gait === "float" ? -2 : 0;
	const hover = gait === "float" ? ([-2, -2, -3, -3, -3, -2][tick % 6] ?? 0) : 0;

	switch (mood) {
		case "walk":
			if (gait === "hop") {
				return [0, [0, -1, -3, -4, -4, -3, -1, 0][tick] ?? 0];
			}

			return [0, gait === "walk" ? ([0, -1, -1, 0][tick % 4] ?? 0) : hover];
		case "hop":
			return [0, rest + (JUMP[tick] ?? 0)];
		case "done":
			return [0, rest + ([0, -2, -4, -5, -4, -2, 0, 0][tick] ?? 0)];
		case "ask":
			return [0, hover + (tick % 2 === 0 ? 0 : -1)];
		case "failed":
			return [[0, -1, 0, 1][tick % 4] ?? 0, rest];
		case "calm":
		case "work":
		case "read":
		case "sleep":
			return [0, hover];
	}
}

interface Drawing {
	readonly canvas: Canvas;
	readonly pet: Drawn;
	readonly part: Part;
	readonly side: 0 | 1;
	readonly mood: Mood;
	readonly tick: number;
	readonly colours: ReadonlyMap<string, string>;
	readonly bodyX: number;
	readonly bodyY: number;
}

function drawPart({ canvas, pet, part, side, mood, tick, colours, bodyX, bodyY }: Drawing): void {
	const other = part.when?.[mood];
	const look = { ...part, ...(other !== undefined && isDrawn(other) ? { ...NO_LOOK, ...other } : other) };

	if (look.hidden === true) {
		return;
	}

	const isClosed = part.moves === "blink" && !isDrawnIn(other) && (mood === "sleep" || (mood !== "ask" && tick === 4));
	const pixels = isClosed ? closed(pixelsOf(look, tick)) : pixelsOf(look, tick);
	const widest = Math.max(0, ...pixels.map((row) => row.length));
	const [width = 1] = pet.size;
	const [left = 0, top = 0] = look.at;

	const [moveX, moveY] =
		part.moves === "orbit" ? orbitShift(pet, part, mood, tick) : partShift(part, side, mood, tick);

	const startX = side === 0 ? left + moveX : width - left - widest - moveX;
	// Eyes look where it goes; a mirrored part moves with them, not against them.
	const glance = part.moves === "blink" && mood === "walk" ? 1 : 0;

	if (part.moves === "twinkle" && tick % 4 === 3) {
		return;
	}

	for (const [y, row] of pixels.entries()) {
		for (const [x, key] of row.entries()) {
			const colour = isEmpty(key) ? undefined : colours.get(key);

			if (colour !== undefined) {
				const across = side === 0 ? x : widest - 1 - x;
				canvas.set(PAD.side + startX + across + bodyX + glance, PAD.top + top + y + moveY + bodyY, colour);
			}
		}
	}
}

const NO_LOOK = { rows: undefined, frames: undefined, oval: undefined, box: undefined } as const;

type AnyLook = { readonly [Key in keyof Look]?: Look[Key] | undefined };

function isDrawn({ rows, frames, oval, box }: AnyLook): boolean {
	return rows !== undefined || frames !== undefined || oval !== undefined || box !== undefined;
}

function isDrawnIn(look: Look | undefined): boolean {
	return look !== undefined && isDrawn(look);
}

function pixelsOf({ rows, frames, oval, box, colour = "." }: AnyLook, tick: number): readonly (readonly string[])[] {
	const shown = frames === undefined ? rows : frames[tick % frames.length];

	if (shown !== undefined) {
		return shown.map((row) => Array.from(row));
	}

	const [width = 0, height = 0] = oval ?? box ?? [];

	return Array.from({ length: height }, (_row, y) =>
		Array.from({ length: width }, (_column, x) => {
			const across = (x + 0.5 - width / 2) / (width / 2);
			const down = (y + 0.5 - height / 2) / (height / 2);

			return oval === undefined || across ** 2 + down ** 2 <= 1 ? colour : ".";
		}),
	);
}

/** An eye shut: one line of its darkest colour in its lower half. */
function closed(pixels: readonly (readonly string[])[]): readonly (readonly string[])[] {
	const row = Math.floor(pixels.length / 2);
	const counts = new Map<string, number>();

	for (const key of pixels.flat()) {
		if (!isEmpty(key)) {
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
	}

	const [most = "."] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];

	return pixels.map((line, y) => (y === row ? line.map(() => most) : []));
}

/** Parts that orbit follow each other around, at the same distance. */
function orbitShift({ parts }: Drawn, part: Part, mood: Mood, tick: number): readonly [number, number] {
	const all = parts.filter(({ moves }) => moves === "orbit");
	const turn = 2 * Math.PI * (tick / COUNT[mood] + all.indexOf(part) / all.length);

	return [Math.round(ORBIT.wide * Math.sin(turn)), Math.round(-ORBIT.high * Math.cos(turn))];
}

function partShift({ moves = "breathe" }: Part, side: 0 | 1, mood: Mood, tick: number): readonly [number, number] {
	const isBusy = mood === "walk" || mood === "ask" || mood === "done" || mood === "hop";
	const breath = (mood === "calm" || mood === "sleep" || mood === "read") && tick % 6 >= 2 && tick % 6 <= 4 ? 1 : 0;
	const beat = tick % 2;

	switch (moves) {
		case "still":
		case "orbit":
		case "twinkle":
			return [0, 0];
		case "breathe":
		case "blink":
			return [0, breath];
		case "step": {
			const phase = (tick + side * 2) % 4;

			return mood === "walk" ? [[1, 0, -1, 0][phase] ?? 0, [0, -1, 0, 0][phase] ?? 0] : [0, 0];
		}

		case "wag":
			return [0, breath + (isBusy ? beat * 2 - 1 : Math.floor(tick / 2) % 2)];
		case "flap":
			return [0, breath + (isBusy ? beat * 3 - 1 : Math.floor(tick / 3) % 2)];
		case "sway":
			return [[0, 1, 1, 0, -1, -1][tick % 6] ?? 0, breath];
		case "wave":
			return mood === "ask" || (mood === "done" && side === 0) ? [0, -3 - beat] : [0, breath];
		case "bounce":
			return [0, breath + (isBusy ? beat : 0) - (mood === "work" ? beat : 0)];
	}
}

/** `drawn` turned by `quarter` quarters around the middle of its body. */
function rolled(drawn: Canvas, { size }: Drawn, quarter: number): Canvas {
	const [width = 1, height = 1] = size;
	const turned = new Canvas(drawn.width, drawn.height);
	const middleX = PAD.side + (width - 1) / 2;
	const middleY = PAD.top + (height - 1) / 2;

	const [cos = 1, sin = 0] =
		[
			[1, 0],
			[0, 1],
			[-1, 0],
			[0, -1],
		][quarter] ?? [];

	for (let y = 0; y < drawn.height; y++) {
		for (let x = 0; x < drawn.width; x++) {
			const fromX = Math.round(middleX + (x - middleX) * cos + (y - middleY) * sin);
			const fromY = Math.round(middleY - (x - middleX) * sin + (y - middleY) * cos);
			turned.set(x, y, drawn.at(fromX, fromY));
		}
	}

	return turned;
}

function outlined(drawn: Canvas, line: string): Canvas {
	const whole = new Canvas(drawn.width, drawn.height);

	for (let y = 0; y < drawn.height; y++) {
		for (let x = 0; x < drawn.width; x++) {
			const isBeside = [drawn.at(x - 1, y), drawn.at(x + 1, y), drawn.at(x, y - 1), drawn.at(x, y + 1)].some(
				(colour) => colour !== undefined,
			);

			whole.set(x, y, drawn.at(x, y) ?? (isBeside ? line : undefined));
		}
	}

	return whole;
}

function drawProp(canvas: Canvas, mood: Mood, tick: number, bodyY: number): void {
	const middle = Math.floor(canvas.width / 2);
	const top = canvas.pixels.findIndex((colour) => colour !== undefined);
	const head = Math.floor(Math.max(0, top) / canvas.width);

	if (mood === "ask") {
		const y = Math.max(0, head - 7);
		canvas.fill(middle - 5, y, 11, 7, PROP.ink);
		canvas.fill(middle - 4, y + 1, 9, 5, PROP.paper);

		for (const step of [0, 1, 2, 3]) {
			canvas.set(middle - 4 + step, y + 1 + Math.floor(step * 0.8), PROP.line);
			canvas.set(middle + 4 - step, y + 1 + Math.floor(step * 0.8), PROP.line);
		}

		canvas.fill(middle - 1, y + 3, 3, 2, PROP.seal);
	}

	if (mood === "work") {
		const y = canvas.height - 6;
		canvas.fill(middle - 5, y, 11, 5, PROP.edge);
		canvas.fill(middle - 4, y + 1, 9, 3, PROP.metal);
		canvas.set(middle, y + 2, tick % 2 === 0 ? PROP.seal : PROP.paper);
		canvas.fill(middle - 6, y + 5, 13, 1, PROP.ink);
	}

	if (mood === "read") {
		const y = canvas.height - 8;
		canvas.fill(middle - 5, y, 11, 7, PROP.ink);
		canvas.fill(middle - 4, y + 1, 9, 5, PROP.paper);
		canvas.fill(middle - 3, y + 2, 1 + tick, 1, PROP.edge);
		canvas.fill(middle - 3, y + 4, 4, 1, PROP.line);
	}

	if (mood === "sleep") {
		for (const [x, y] of [
			[canvas.width - 7, head + 1 - (tick % 3)],
			[canvas.width - 4, head - 4 - (tick % 3)],
		] as const) {
			canvas.fill(x, y, 3, 1, SLEEPY);
			canvas.set(x + 1, y + 1, SLEEPY);
			canvas.fill(x, y + 2, 3, 1, SLEEPY);
		}
	}

	if (mood === "failed") {
		canvas.fill(canvas.width - 5, head + 2 + (tick % 4) + bodyY, 1, 2, TEAR);
	}
}
