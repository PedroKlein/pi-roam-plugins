// Reads a pet somebody shared: the plugin's own file, or a Codex pet's picture with its pet.json.
import { type Pet, problemsOf, SHEET_MAX, type Sheet } from "./pet.ts";

const COLUMNS = 8;
const ROWS = 9;
const CELL = { width: 96, height: 104 } as const;
/** A Codex sheet's cells are 192 by 208; newer ones have two more rows. */
const SHEET_WIDTH = 1536;
const SHEET_HEIGHTS = [1872, 2288] as const;

/** What was read, or why it is no pet. */
export type Read = { readonly pet: Pet } | { readonly wrong: string };

/** The pet in `text`, as somebody copied it. */
export function petIn(text: string): Read {
	let value: unknown;

	try {
		value = JSON.parse(text);
	} catch {
		return { wrong: "" };
	}

	const [problem] = problemsOf(value);

	return problem === undefined ? { pet: value as Pet } : { wrong: problem };
}

/** The pet in the files somebody chose. */
export async function petFrom(files: readonly File[]): Promise<Read> {
	const picture = files.find(({ type }) => type === "image/webp" || type === "image/png");
	const text = await files.find(({ name }) => name.endsWith(".json"))?.text();

	if (picture === undefined) {
		return petIn(text ?? "");
	}

	const facts = factsIn(text);
	const image = await createImageBitmap(picture);

	if (image.width !== SHEET_WIDTH || !SHEET_HEIGHTS.some((height) => height === image.height)) {
		return { wrong: `${String(image.width)} × ${String(image.height)}` };
	}

	const canvas = document.createElement("canvas");
	canvas.width = CELL.width * COLUMNS;
	canvas.height = CELL.height * ROWS;
	const brush = canvas.getContext("2d", { willReadFrequently: true });

	if (brush === null) {
		return { wrong: "" };
	}

	const wide = SHEET_WIDTH / COLUMNS;
	brush.imageSmoothingQuality = "high";
	brush.drawImage(image, 0, 0, SHEET_WIDTH, wide * (13 / 12) * ROWS, 0, 0, canvas.width, canvas.height);

	const frames = Array.from({ length: ROWS }, (_row, row) => {
		const isDrawn = Array.from({ length: COLUMNS }, (_column, column) => {
			const { data } = brush.getImageData(column * CELL.width, row * CELL.height, CELL.width, CELL.height);

			return data.some((value, at) => at % 4 === 3 && value > 0);
		});

		return isDrawn.lastIndexOf(true) + 1;
	});

	const sheet = [canvas.toDataURL("image/webp", 0.9), canvas.toDataURL("image/png")].find(
		(url) => url.length <= SHEET_MAX,
	);

	if (sheet === undefined) {
		return { wrong: "" };
	}

	const pet: Sheet = {
		pet: 1,
		name: (facts.displayName ?? picture.name.replace(/\.\w+$/, "")).slice(0, 40) || "Pet",
		about: (facts.description ?? "").slice(0, 200),
		sheet,
		frames,
		smooth: true,
	};

	const [problem] = problemsOf(pet);

	return problem === undefined ? { pet } : { wrong: problem };
}

function factsIn(text: string | undefined): { readonly displayName?: string; readonly description?: string } {
	try {
		const facts = JSON.parse(text ?? "{}") as Record<string, unknown>;
		const { displayName, description } = facts;

		return {
			...(typeof displayName === "string" ? { displayName } : {}),
			...(typeof description === "string" ? { description } : {}),
		};
	} catch {
		return {};
	}
}
