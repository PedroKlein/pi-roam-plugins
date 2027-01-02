// What this plugin reads on the machine a session works on: recordings, the lines a part was read from, and whether they
// are still there. Worker code only.
import { createHash } from "node:crypto";
import { type Context, epochNow, invalid } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { type Changed, LINES_MAX, type Piece, RECORDING_MAX, type Recording, type Source } from "../contract.ts";

type File = Extract<Source, { readonly kind: "file" }>;

/** Where a file is, for one the agent may show to everybody here. */
async function openTo(env: ExecutionEnv, file: string, context: Context): Promise<string> {
	const path = await env.canonicalPath(file, context);

	if (!path.ok) {
		throw invalid("args", `${file} can't be read: ${path.error.message}`);
	}

	const folder = await env.canonicalPath(".", context);

	if (isPrivate(folder.ok ? path.value.replace(folder.value, "") : path.value)) {
		throw invalid("args", `${file} may hold secrets, and everybody here would see it.`);
	}

	return path.value;
}

/** Folders and files with a dot in front hold keys and sign-ins; packages are full of harmless ones. */
function isPrivate(path: string): boolean {
	const own = path.replace(/^.*[/\\]node_modules[/\\]/u, "");

	return /(?:^|[/\\])\.[^/\\]/u.test(own) || /\.(?:pem|key|p12|pfx)$/iu.test(own);
}

async function textOf(env: ExecutionEnv, path: string, context: Context): Promise<string> {
	const text = await env.readTextFile(path, context);

	if (!text.ok) {
		throw invalid("args", `${path} can't be read: ${text.error.message}`);
	}

	return text.value;
}

export async function recordingAt(
	env: ExecutionEnv,
	file: string,
	context: Context,
): Promise<{ readonly text: string; readonly at: number }> {
	const path = await openTo(env, file, context);
	const info = await env.fileInfo(path, context);

	if (!info.ok) {
		throw invalid("args", `${file} can't be read: ${info.error.message}`);
	}

	if (info.value.size > RECORDING_MAX) {
		throw invalid(
			"args",
			`${file} has ${String(info.value.size)} bytes, and a recording at most ${String(RECORDING_MAX)}: keep less in it.`,
		);
	}

	return { text: await textOf(env, path, context), at: Math.round(info.value.mtimeMs) };
}

/** Lines `from` to `to` of a file, as they are now; all of a short file without them. */
export async function linesAt(
	env: ExecutionEnv,
	{ file, lines }: { readonly file: string; readonly lines?: string | undefined },
	context: Context,
): Promise<File> {
	const path = await openTo(env, file, context);
	const all = (await textOf(env, path, context)).split("\n");
	const [from = 1, to = lines === undefined ? all.length : from] = lines?.split("-").map(Number) ?? [];
	const text = all.slice(from - 1, to).join("\n");

	// Numbers that can't be read, as in "3, 7", are never in order.
	if (!(from >= 1 && to >= from && from <= all.length)) {
		throw invalid("args", `${file} has ${String(all.length)} lines, so not ${lines ?? "these"}.`);
	}

	if (text.length > LINES_MAX) {
		throw invalid("args", `That is too much of ${file}: name the lines it rests on, such as \`lines: "212-240"\`.`);
	}

	return { kind: "file", file, path, from, to: Math.min(to, all.length), text, at: epochNow() };
}

/** The files a recording ran, as they are now. */
export async function filesRun(
	env: ExecutionEnv,
	files: readonly string[],
	context: Context,
): Promise<Recording["of"]> {
	return Promise.all(
		files.map(async (file) => {
			const path = await openTo(env, file, context);

			return { file, path, hash: hashOf(await textOf(env, path, context)) };
		}),
	);
}

/**
 * The files that no longer hold what a part was read from, and those its recordings ran that are different now. Lines
 * that only moved are still there.
 */
export async function changedIn(
	env: ExecutionEnv,
	pieces: readonly Piece[],
	recordings: readonly Recording[],
	context: Context,
): Promise<readonly Changed[]> {
	const asked = pieces.flatMap(({ id: piece, sources, recordings: drawn }) => [
		...sources.flatMap((source) =>
			source.kind === "file" ? [{ piece, ...source, isSame: (now: string) => now.includes(source.text) }] : [],
		),
		...recordings
			.filter(({ id }) => drawn.includes(id))
			.flatMap(({ id, of }) =>
				of.map(({ file, path, hash }) => ({
					piece,
					file,
					path,
					from: id,
					isSame: (now: string) => hashOf(now) === hash,
				})),
			),
	]);

	const texts = new Map(
		await Promise.all(
			[...new Set(asked.map(({ path }) => path))].map(
				async (path) => [path, await env.readTextFile(path, context)] as const,
			),
		),
	);

	return asked.flatMap(({ piece, path, file, from, isSame }) => {
		const now = texts.get(path);
		const isGone = now?.ok !== true;

		return !isGone && isSame(now.value) ? [] : [{ piece, file, from, ...(isGone ? { isGone: true as const } : {}) }];
	});
}

function hashOf(text: string): string {
	return createHash("sha256").update(text).digest("hex");
}
