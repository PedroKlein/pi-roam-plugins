// What Pi reads about a terminal.
const CHARS_MAX = 6000;

/** The end of `output`, without the shell's own goodbye. */
export function lastLines(output: string, count: number): string {
	const lines = output.trimEnd().split("\n");

	while (/^(?:exit|logout)?$/.test(lines.at(-1)?.trim() ?? "-")) {
		lines.pop();
	}

	return lines.slice(-count).join("\n").slice(-CHARS_MAX);
}

export function tookWords(ms: number): string {
	const seconds = Math.round(ms / 1000);
	const minutes = Math.floor(seconds / 60);
	const hours = Math.floor(minutes / 60);

	if (hours > 0) {
		return `${String(hours)} h ${String(minutes % 60)} min`;
	}

	return minutes > 0 ? `${String(minutes)} min ${String(seconds % 60)} s` : `${String(seconds)} s`;
}
