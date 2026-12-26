// What a side chat may do: read files, list them and search them. The last two are its own tools, installed for every
// conversation of the session and hidden from each of them by `HIDDEN`, which only a side chat leaves out.
import { described, invalid, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { defineExtension, wrapTool } from "@earendil-works/pi-roam/v1/worker";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { sidePlugin } from "../plugin.ts";

const FILES_MAX = 500;
const FOUND_MAX = 200;
const LINE_MAX = 300;
const SEARCH_SECONDS = 20;

/** Left out of a listing and a search. */
const SKIPPED = ["node_modules", ".git"];

const Folder = opt(described(str({ min: 1, max: 1000 }), "A folder, the project's own when left out."));

const listFiles = defineTool({
	name: "list_files",
	direct: true,
	description: `Lists the files below a folder, without those git ignores. At most ${String(FILES_MAX)}.`,
	parameters: obj({ folder: Folder }),
	replay: "safe",
	execute: async ({ folder }, api, context) => {
		const listed = await api.env?.listFiles?.(folder ?? ".", { exclude: SKIPPED, maxEntries: FILES_MAX }, context);

		if (listed?.ok !== true) {
			throw invalid(
				"args",
				`That folder can't be listed${listed === undefined ? "" : `: ${listed.error.message}`}.`,
			);
		}

		const files = listed.value.entries.filter(({ kind }) => kind !== "directory").map(({ path }) => path);

		return text([...files, ...(listed.value.truncated ? ["(more files left out)"] : [])], "No files there.");
	},
});

const searchFiles = defineTool({
	name: "search_files",
	direct: true,
	description: "Finds the lines that hold a text in the files below a folder, with their file and line number.",
	parameters: obj({ text: described(str({ min: 1, max: 500 }), "The exact text."), folder: Folder }),
	replay: "safe",
	execute: async ({ text: wanted, folder }, api, context) => {
		const lines: string[] = [];
		let rest = "";

		const ran = await api.env?.exec(
			[
				"grep",
				"-rnIF",
				...SKIPPED.map((name) => `--exclude-dir=${name}`),
				"-m",
				"20",
				"-e",
				wanted,
				"--",
				folder ?? ".",
			],
			{
				timeout: SEARCH_SECONDS,
				onOutput: (chunk, _context, { stream }) => {
					if (stream === "stdout" && lines.length <= FOUND_MAX) {
						const parts = (rest + chunk).split("\n");
						rest = (parts.pop() ?? "").slice(0, LINE_MAX);
						lines.push(...parts.map((line) => line.slice(0, LINE_MAX)));
					}
				},
			},
			context,
		);

		if (ran?.ok !== true) {
			throw invalid("args", `The search failed${ran === undefined ? "" : `: ${ran.error.message}`}.`);
		}

		return text(
			[...lines.slice(0, FOUND_MAX), ...(lines.length > FOUND_MAX ? ["(more lines left out)"] : [])],
			"Nothing found.",
		);
	},
});

/** The tools only side chats have. */
export const READING = [listFiles, searchFiles];

/** Brings the reading tools. */
export const Reading = defineExtension({ name: sidePlugin.id("reading"), tools: READING });

/** Keeps the reading tools from every conversation that has this extension. */
export const Hidden = defineExtension({
	name: sidePlugin.id("hidden"),
	wraps: READING.map((tool) => wrapTool(tool, (base) => ({ ...base, callers: [] }))),
});

function text(lines: readonly string[], none: string): { output: [{ type: "text"; text: string }] } {
	return { output: [{ type: "text", text: lines.length === 0 ? none : lines.join("\n") }] };
}
