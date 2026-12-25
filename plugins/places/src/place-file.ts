// `place.json` in a config folder: what Roam items the place should have. Pure: parsing and the items it asks for.
import type { McpTransportInput } from "@earendil-works/pi-roam/v1/mcp";

/** A switch thing's switches as `place.json` sets them: each left out stays on. */
type Switches = Readonly<Record<string, boolean>>;

/** One Roam item `place.json` asks for: which, its name, its make input, and a fingerprint of that input. */
export type WantedItem =
	| { readonly kind: "mcp"; readonly name: string; readonly input: { readonly transport: McpTransportInput } }
	| { readonly kind: "skills" | "agents-files" | "templates"; readonly name: string; readonly input: Switches };

/** What a `place.json` asks for, and what in it couldn't be used. */
export interface PlaceFile {
	readonly items: readonly WantedItem[];
	readonly problems: readonly string[];
}

const SWITCH_KEYS = {
	skills: ["user", "project"],
	"agents-files": ["serverGlobal", "machineGlobal", "workingFolder"],
	templates: ["user", "project"],
} as const;

const SWITCH_FIELDS = { skills: "skills", "agents-files": "agentsFiles", templates: "templates" } as const;

const SWITCH_NAMES = { skills: "Skills", "agents-files": "AGENTS.md files", templates: "Prompt templates" } as const;

/** Parses a `place.json` text: its MCP servers and prompt switches; anything else is a problem, never a throw. */
export function parsePlaceFile(text: string): PlaceFile {
	let json: unknown;

	try {
		json = JSON.parse(text);
	} catch (error) {
		return { items: [], problems: [`place.json is not valid JSON: ${String(error)}`] };
	}

	if (!isRecord(json)) {
		return { items: [], problems: ["place.json is not an object"] };
	}

	const problems: string[] = [];
	const items: WantedItem[] = [...mcpItems(json["mcp"], problems)];

	for (const kind of ["skills", "agents-files", "templates"] as const) {
		const item = switchItem(kind, json[SWITCH_FIELDS[kind]], problems);

		if (item !== undefined) {
			items.push(item);
		}
	}

	for (const key of Object.keys(json)) {
		if (!["mcp", "skills", "agentsFiles", "templates", "$schema"].includes(key)) {
			problems.push(`place.json: unknown key "${key}" (left out)`);
		}
	}

	return { items, problems };
}

/** A stable text for an item: the same input always gives the same text, whatever its keys' order. */
export function fingerprintOf(item: WantedItem): string {
	return JSON.stringify(sorted({ kind: item.kind, name: item.name, input: item.input }));
}

function mcpItems(value: unknown, problems: string[]): WantedItem[] {
	if (value === undefined) {
		return [];
	}

	if (!isRecord(value)) {
		problems.push("place.json: mcp is not an object of servers by name");

		return [];
	}

	return Object.entries(value).flatMap(([name, server]): WantedItem[] => {
		const transport = transportOf(server);

		if (transport === undefined) {
			problems.push(`place.json: mcp.${name} needs a "url", or a "command" with optional "args" and "folder"`);

			return [];
		}

		return [{ kind: "mcp", name, input: { transport } }];
	});
}

function transportOf(server: unknown): McpTransportInput | undefined {
	if (!isRecord(server)) {
		return undefined;
	}

	const { url, command, args, folder } = server;

	if (typeof url === "string" && /^https?:\/\/\S+$/.test(url)) {
		return { kind: "http", url };
	}

	if (typeof command !== "string" || command === "") {
		return undefined;
	}

	const argList = args === undefined ? [] : args;

	if (!Array.isArray(argList) || !argList.every((a): a is string => typeof a === "string")) {
		return undefined;
	}

	return typeof folder === "string"
		? { kind: "stdio", command, args: argList, folder }
		: { kind: "stdio", command, args: argList };
}

function switchItem(kind: keyof typeof SWITCH_KEYS, value: unknown, problems: string[]): WantedItem | undefined {
	if (value === undefined) {
		return undefined;
	}

	const field = SWITCH_FIELDS[kind];

	if (!isRecord(value)) {
		problems.push(`place.json: ${field} is not an object of switches`);

		return undefined;
	}

	const known: readonly string[] = SWITCH_KEYS[kind];
	const input: Record<string, boolean> = {};

	for (const [key, on] of Object.entries(value)) {
		if (!known.includes(key) || typeof on !== "boolean") {
			problems.push(`place.json: ${field}.${key} is not one of ${known.join(", ")} set to true or false`);
			continue;
		}

		input[key] = on;
	}

	return { kind, name: SWITCH_NAMES[kind], input };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sorted(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(sorted);
	}

	if (isRecord(value)) {
		return Object.fromEntries(
			Object.keys(value)
				.sort((a, b) => a.localeCompare(b))
				.map((key) => [key, sorted(value[key])]),
		);
	}

	return value;
}
