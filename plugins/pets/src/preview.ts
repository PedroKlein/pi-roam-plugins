// The picture an agent gets of a pet it drew: two frames of every mood, as a PNG.
import { crc32, deflateSync } from "node:zlib";
import { type Frame, frameSize, framesOf } from "./frames.ts";
import { type Drawn, MOODS } from "./pet.ts";

const SCALE = 5;
const COLUMNS = 6;
const PAPER = [0xf4, 0xf4, 0xf0] as const;

/** Every mood of `pet` twice, left to right and top to bottom in the order of `MOODS`, as base64. */
export function previewOf(pet: Drawn): string {
	const [width, height] = frameSize(pet);

	const shown = MOODS.flatMap((mood): readonly Frame[] => {
		const frames = framesOf(pet, mood);

		return frames.filter((_frame, tick) => tick === 0 || tick === Math.floor(frames.length / 2));
	});

	const wide = width * COLUMNS * SCALE;
	const high = height * Math.ceil(shown.length / COLUMNS) * SCALE;
	const lines = Buffer.alloc((wide * 3 + 1) * high);

	for (let y = 0; y < high; y++) {
		for (let x = 0; x < wide; x++) {
			const across = Math.floor(x / SCALE);
			const down = Math.floor(y / SCALE);
			const frame = shown[Math.floor(down / height) * COLUMNS + Math.floor(across / width)];
			const colour = frame?.pixels[(down % height) * width + (across % width)];
			lines.set(colour === undefined ? PAPER : Buffer.from(colour.slice(1), "hex"), y * (wide * 3 + 1) + 1 + x * 3);
		}
	}

	const header = Buffer.alloc(13);
	header.writeUInt32BE(wide, 0);
	header.writeUInt32BE(high, 4);
	header.set([8, 2], 8);

	return Buffer.concat([
		Buffer.from("89504e470d0a1a0a", "hex"),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(lines)),
		chunk("IEND", Buffer.alloc(0)),
	]).toString("base64");
}

function chunk(type: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
	const whole = Buffer.alloc(body.length + 8);
	whole.writeUInt32BE(data.length, 0);
	whole.set(body, 4);
	whole.writeUInt32BE(crc32(body), body.length + 4);

	return whole;
}
