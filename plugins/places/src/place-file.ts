// `place.json` in a config folder: what Roam items the place should have. Pure: parsing and the items it asks for.
import type { McpTransportInput } from "@earendil-works/pi-roam/v1/mcp";

/** A switch thing's switches as `place.json` sets them: each left out stays on. */
type Switches = Readonly<Record<string, boolean>>;

/** One Roam item `place.json` asks for: which, its name, its make input, and a fingerprint of that input. */
export type WantedItem =
	| { readonly kind: "mcp"; readonly name: string; readonly input: { readonly transport: McpTransportInput } }
	| { readonly kind: "skills" | "agents-files" | "templates"; readonly name: string; readonly input: Switches }
	| { readonly kind: "defaults"; readonly name: string; readonly input: WantedModel }
	| { readonly kind: "tools"; readonly name: string; readonly input: WantedTools }
	| { readonly kind: "instructions"; readonly name: string; readonly input: { readonly text: string } };

/**
 * The Instructions item for a config folder's `instructions.md` text, named after its place (`place`, as the prompt and
 * Settings show it); none for an empty one.
 */
export function instructionsItem(text: string, place: string): WantedItem | undefined {
	const trimmed = text.trim();

	return trimmed === "" ? undefined : { kind: "instructions", name: place, input: { text: trimmed } };
}

/**
 * An agent tools item `place.json` asks for, by its tools' namespace (`pi__tools__coding`): the switches off, sorted,
 * and `enabled` for the kinds with one on/off switch of their own (code mode, subagents).
 */
export interface WantedTools {
	readonly disabled: readonly string[];
	readonly enabled?: boolean;
}

/** How hard a model thinks, as Roam's model choices take it. */
export const THINKING = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

/** The model new sessions below the place start with: a model id, its thinking level, and optionally its provider's name. */
export interface WantedModel {
	readonly model: string;
	readonly thinking: (typeof THINKING)[number];
	readonly provider?: string;
}

/** A repo kept for reading, and why. */
export interface WantedReference {
	readonly repo: string;
	readonly reason: string;
}

/** A page to read, why, and the repo it is about, if only one. */
export interface WantedLink {
	readonly url: string;
	readonly name: string;
	readonly reason: string;
	readonly repo?: string;
}

/** Another workstream to read, by its `place.json` id, and why. */
export interface WantedWorkstream {
	readonly id: string;
	readonly reason: string;
}

/** How one repo relates to another: `from` `kind` `to`, with a note. */
export interface WantedConnection {
	readonly from: string;
	readonly to: string;
	readonly kind: (typeof CONNECTION_KINDS)[number];
	readonly note: string;
}

/** How one repo relates to another, read "from <kind> to" (pi-repos' connection kinds, and plain `related`). */
export const CONNECTION_KINDS = [
	"depends-on",
	"deploys-to",
	"configures",
	"shared-lib",
	"imports",
	"consumes",
	"related",
] as const;

/**
 * What `place.json` says about the place itself: its stable id, kind and name (for import), repos, references,
 * connections and model.
 */
export interface PlaceMeta {
	readonly id?: string;
	readonly kind?: "profile" | "workstream";
	readonly name?: string;
	readonly repos: readonly string[];
	readonly references: readonly WantedReference[];
	readonly links: readonly WantedLink[];
	readonly connections: readonly WantedConnection[];
	readonly workstreams: readonly WantedWorkstream[];
	readonly model?: WantedModel;
}

/** What a `place.json` asks for, and what in it couldn't be used. */
export interface PlaceFile {
	readonly meta: PlaceMeta;
	readonly items: readonly WantedItem[];
	readonly problems: readonly string[];
}

const META_KEYS = ["$schema", "id", "kind", "name", "repos", "references", "connections", "workstreams", "model"];

const FILE_ID = /^[\w.-]{1,100}$/;

/** A web page's address. */
export const WEB_ADDRESS = /^https?:\/\/[^\s/]+\S*$/;

const IDENTITY = /^[^/\s]+\/[^/\s]+\/[^/\s]+$/;

const SWITCH_KEYS = {
	skills: ["user", "project"],
	"agents-files": ["serverGlobal", "machineGlobal", "workingFolder"],
	templates: ["user", "project"],
} as const;

const SWITCH_FIELDS = { skills: "skills", "agents-files": "agentsFiles", templates: "templates" } as const;

const SWITCH_NAMES = { skills: "Skills", "agents-files": "AGENTS.md files", templates: "Prompt templates" } as const;

/** Parses a `place.json` text: its MCP servers, prompt switches and tool switches; anything else is a problem, never a throw. */
export function parsePlaceFile(text: string): PlaceFile {
	let json: unknown;

	try {
		json = JSON.parse(text);
	} catch (error) {
		return { meta: NO_META, items: [], problems: [`place.json is not valid JSON: ${String(error)}`] };
	}

	if (!isRecord(json)) {
		return { meta: NO_META, items: [], problems: ["place.json is not an object"] };
	}

	const problems: string[] = [];
	const meta = metaOf(json, problems);
	const items: WantedItem[] = [...mcpItems(json["mcp"], problems)];

	for (const kind of ["skills", "agents-files", "templates"] as const) {
		const item = switchItem(kind, json[SWITCH_FIELDS[kind]], problems);

		if (item !== undefined) {
			items.push(item);
		}
	}

	items.push(...toolItems(json["tools"], problems));

	for (const key of Object.keys(json)) {
		if (![...META_KEYS, "mcp", "skills", "agentsFiles", "templates", "tools"].includes(key)) {
			problems.push(`place.json: unknown key "${key}" (left out)`);
		}
	}

	if (meta.model !== undefined) {
		items.push({ kind: "defaults", name: "Session defaults", input: meta.model });
	}

	return { meta, items, problems };
}

const NO_META: PlaceMeta = { repos: [], references: [], links: [], connections: [], workstreams: [] };

function metaOf(json: Record<string, unknown>, problems: string[]): PlaceMeta {
	const { id, kind, name, repos, model } = json;

	const meta: { -readonly [K in keyof PlaceMeta]: PlaceMeta[K] } = {
		repos: [],
		...referencesOf(json["references"], problems),
		connections: connectionsOf(json["connections"], problems),
		workstreams: workstreamsOf(json["workstreams"], problems),
	};

	if (typeof id === "string" && FILE_ID.test(id)) {
		meta.id = id;
	} else if (id !== undefined) {
		problems.push("place.json: id must be 1 to 100 letters, digits, '.', '_' or '-'");
	}

	if (kind === "profile" || kind === "workstream") {
		meta.kind = kind;
	} else if (kind !== undefined) {
		problems.push('place.json: kind must be "profile" or "workstream"');
	}

	if (typeof name === "string" && name.trim() !== "" && name.length <= 200) {
		meta.name = name.trim();
	} else if (name !== undefined) {
		problems.push("place.json: name must be a text of 1 to 200 characters");
	}

	if (Array.isArray(repos) && repos.every((r): r is string => typeof r === "string" && IDENTITY.test(r))) {
		meta.repos = repos;
	} else if (repos !== undefined) {
		problems.push("place.json: repos must be a list of host/owner/repo");
	}

	const wanted = modelOf(model);

	if (wanted !== undefined) {
		meta.model = wanted;
	} else if (model !== undefined) {
		problems.push(
			`place.json: model needs a "model" id, with optional "thinking" (${THINKING.join(", ")}) and "provider" (its name)`,
		);
	}

	return meta;
}

function referencesOf(value: unknown, problems: string[]): Pick<PlaceMeta, "references" | "links"> {
	const references: WantedReference[] = [];
	const links: WantedLink[] = [];

	if (value !== undefined && !Array.isArray(value)) {
		problems.push("place.json: references must be a list");
	}

	for (const entry of Array.isArray(value) ? (value as unknown[]) : []) {
		const { repo, url, name, reason } = isRecord(entry) ? entry : {};
		const why = typeof reason === "string" ? reason.slice(0, 500) : "";

		const known = typeof repo === "string" && IDENTITY.test(repo) ? { repo } : undefined;

		if (url === undefined && known !== undefined) {
			references.push({ ...known, reason: why });
		} else if (
			isAddress(url) &&
			typeof name === "string" &&
			name.trim() !== "" &&
			(repo === undefined || known !== undefined)
		) {
			links.push({ url, name: name.trim().slice(0, 100), reason: why, ...known });
		} else {
			problems.push(
				'place.json: each reference needs a "repo" (host/owner/repo), or a "url" (https://…) and its "name" (with the ' +
					'"repo" it is about, if only one), and an optional "reason"',
			);
		}
	}

	return { references, links };
}

function isAddress(value: unknown): value is string {
	return typeof value === "string" && value.length <= 2000 && WEB_ADDRESS.test(value);
}

function workstreamsOf(value: unknown, problems: string[]): WantedWorkstream[] {
	if (value === undefined) {
		return [];
	}

	if (!Array.isArray(value)) {
		problems.push("place.json: workstreams must be a list");

		return [];
	}

	return (value as unknown[]).flatMap((entry): WantedWorkstream[] => {
		if (isRecord(entry) && typeof entry["id"] === "string" && FILE_ID.test(entry["id"])) {
			const reason = typeof entry["reason"] === "string" ? entry["reason"].slice(0, 500) : "";

			return [{ id: entry["id"], reason }];
		}

		problems.push('place.json: each workstream needs an "id" (another place.json\'s id) and an optional "reason"');

		return [];
	});
}

function connectionsOf(value: unknown, problems: string[]): WantedConnection[] {
	if (value === undefined) {
		return [];
	}

	if (!Array.isArray(value)) {
		problems.push("place.json: connections must be a list");

		return [];
	}

	return (value as unknown[]).flatMap((entry): WantedConnection[] => {
		const kind = isRecord(entry) ? CONNECTION_KINDS.find((k) => k === entry["kind"]) : undefined;

		if (
			isRecord(entry) &&
			kind !== undefined &&
			typeof entry["from"] === "string" &&
			IDENTITY.test(entry["from"]) &&
			typeof entry["to"] === "string" &&
			IDENTITY.test(entry["to"])
		) {
			const note = typeof entry["note"] === "string" ? entry["note"].slice(0, 500) : "";

			return [{ from: entry["from"], to: entry["to"], kind, note }];
		}

		problems.push(
			`place.json: each connection needs "from" and "to" (host/owner/repo), a "kind" (${CONNECTION_KINDS.join(", ")}) and an optional "note"`,
		);

		return [];
	});
}

function modelOf(value: unknown): WantedModel | undefined {
	if (!isRecord(value) || typeof value["model"] !== "string" || value["model"] === "") {
		return undefined;
	}

	const thinking = value["thinking"] ?? "medium";
	const provider = value["provider"];
	const level = THINKING.find((t) => t === thinking);

	if (level === undefined || (provider !== undefined && typeof provider !== "string")) {
		return undefined;
	}

	return provider === undefined
		? { model: value["model"], thinking: level }
		: { model: value["model"], thinking: level, provider };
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

/** A tools namespace as agents read it: two or more parts of `[a-z0-9_]` joined by `__`, each starting with a letter. */
const NAMESPACE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*(?:__[a-z][a-z0-9]*(?:_[a-z0-9]+)*)+$/;

const SWITCH = /^[a-z][a-z0-9_]*$/;

function toolItems(value: unknown, problems: string[]): WantedItem[] {
	if (value === undefined) {
		return [];
	}

	if (!isRecord(value)) {
		problems.push("place.json: tools is not an object of switches by tools namespace");

		return [];
	}

	return Object.entries(value).flatMap(([namespace, switches]): WantedItem[] => {
		if (!NAMESPACE.test(namespace) || !isRecord(switches)) {
			problems.push(
				`place.json: tools.${namespace} must be a tools namespace (like pi__tools__coding) set to an object of switches`,
			);

			return [];
		}

		const disabled: string[] = [];
		let enabled: boolean | undefined;

		for (const [name, on] of Object.entries(switches)) {
			if (!SWITCH.test(name) || typeof on !== "boolean") {
				problems.push(`place.json: tools.${namespace}.${name} must be a switch set to true or false`);
			} else if (name === "enabled") {
				enabled = on;
			} else if (!on) {
				disabled.push(name);
			}
		}

		disabled.sort((a, b) => a.localeCompare(b));

		const input = enabled === undefined ? { disabled } : { disabled, enabled };

		return [{ kind: "tools", name: namespace, input }];
	});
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
