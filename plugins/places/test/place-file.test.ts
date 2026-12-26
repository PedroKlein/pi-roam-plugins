import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fingerprintOf, parsePlaceFile } from "../src/place-file.ts";

describe("parsePlaceFile", () => {
	it("asks for an MCP server per entry and a switch item per switches object", () => {
		const { items, problems } = parsePlaceFile(
			JSON.stringify({
				mcp: {
					jira: { url: "https://mcp.example.com/jira" },
					playwright: { command: "npx", args: ["@playwright/mcp"] },
				},
				skills: { user: false },
				agentsFiles: { workingFolder: true },
			}),
		);

		assert.deepEqual(problems, []);

		assert.deepEqual(items, [
			{ kind: "mcp", name: "jira", input: { transport: { kind: "http", url: "https://mcp.example.com/jira" } } },
			{
				kind: "mcp",
				name: "playwright",
				input: { transport: { kind: "stdio", command: "npx", args: ["@playwright/mcp"] } },
			},
			{ kind: "skills", name: "Skills", input: { user: false } },
			{ kind: "agents-files", name: "AGENTS.md files", input: { workingFolder: true } },
		]);
	});

	it("reports what it can't use and keeps the rest", () => {
		const { items, problems } = parsePlaceFile(
			JSON.stringify({
				mcp: { bad: { args: [] }, ok: { url: "https://x.dev/mcp" } },
				skills: { all: true },
				model: "x",
			}),
		);

		assert.deepEqual(
			items.map((item) => item.name),
			["ok", "Skills"],
		);

		assert.equal(problems.length, 3);
	});

	it("asks for a tool switches item per tools namespace: the switches off sorted, and enabled when given", () => {
		const { items, problems } = parsePlaceFile(
			JSON.stringify({
				tools: {
					pi__tools__coding: { write: false, bash: false, read: true },
					pi__harness__codemode: { enabled: false },
				},
			}),
		);

		assert.deepEqual(problems, []);

		assert.deepEqual(items, [
			{ kind: "tools", name: "pi__tools__coding", input: { disabled: ["bash", "write"] } },
			{ kind: "tools", name: "pi__harness__codemode", input: { disabled: [], enabled: false } },
		]);
	});

	it("reports tools entries that aren't a namespace of switches", () => {
		const { items, problems } = parsePlaceFile(
			JSON.stringify({ tools: { coding: { bash: false }, pi__docs__tools: { list: "off", read: false } } }),
		);

		assert.deepEqual(items, [{ kind: "tools", name: "pi__docs__tools", input: { disabled: ["read"] } }]);
		assert.equal(problems.length, 2);
	});

	it("never throws on broken JSON", () => {
		const { items, problems } = parsePlaceFile("{ nope");

		assert.deepEqual(items, []);
		assert.equal(problems.length, 1);
	});
});

describe("parsePlaceFile's place fields", () => {
	it("reads the place's id, kind, name, repos and model, and asks for Session defaults with the model", () => {
		const { meta, items, problems } = parsePlaceFile(
			JSON.stringify({
				id: "work.kms",
				kind: "workstream",
				name: "kms",
				repos: ["github.com/o/r"],
				model: { model: "claude-haiku-5.5", thinking: "low", provider: "GitHub Copilot" },
			}),
		);

		assert.deepEqual(problems, []);

		assert.deepEqual(meta, {
			id: "work.kms",
			kind: "workstream",
			name: "kms",
			repos: ["github.com/o/r"],
			references: [],
			links: [],
			connections: [],
			workstreams: [],
			model: { model: "claude-haiku-5.5", thinking: "low", provider: "GitHub Copilot" },
		});

		assert.deepEqual(items, [
			{
				kind: "defaults",
				name: "Session defaults",
				input: { model: "claude-haiku-5.5", thinking: "low", provider: "GitHub Copilot" },
			},
		]);
	});

	it("thinks at medium unless told, and reports fields it can't use", () => {
		const { meta, problems } = parsePlaceFile(
			JSON.stringify({ id: "a b", kind: "team", repos: ["nope"], model: { model: "m" } }),
		);

		assert.deepEqual(meta, {
			repos: [],
			references: [],
			links: [],
			connections: [],
			workstreams: [],
			model: { model: "m", thinking: "medium" },
		});

		assert.equal(problems.length, 3);
	});

	it("reads references and connections, and reports entries it can't use", () => {
		const { meta, problems } = parsePlaceFile(
			JSON.stringify({
				references: [{ repo: "github.com/o/lib", reason: "its API" }, { repo: "nope" }],
				connections: [
					{ from: "github.com/o/app", to: "github.com/o/lib", kind: "depends-on" },
					{ from: "github.com/o/app", to: "github.com/o/lib", kind: "likes" },
				],
			}),
		);

		assert.deepEqual(meta.references, [{ repo: "github.com/o/lib", reason: "its API" }]);

		assert.deepEqual(meta.connections, [
			{ from: "github.com/o/app", to: "github.com/o/lib", kind: "depends-on", note: "" },
		]);

		assert.equal(problems.length, 2);
	});

	it("reads which repo a page is about, and reports one that isn't a repo", () => {
		const board = { url: "https://dash.example.com", name: "Dashboard", reason: "", repo: "github.com/o/app" };

		const { meta, problems } = parsePlaceFile(JSON.stringify({ references: [board, { ...board, repo: "the app" }] }));

		assert.deepEqual(meta.links, [board]);
		assert.deepEqual(meta.references, []);
		assert.equal(problems.length, 1);
	});

	it("reads pages among the references, and reports those without a web address or a name", () => {
		const board = { url: "https://tickets.example.com/projects/SHOP", name: "SHOP", reason: "its tickets" };

		const { meta, problems } = parsePlaceFile(
			JSON.stringify({
				references: [
					board,
					{ repo: "github.com/o/lib" },
					{ url: "https://wiki.example.com" },
					{ url: "javascript:alert(1)", name: "Bad" },
				],
			}),
		);

		assert.deepEqual(meta.links, [board]);
		assert.deepEqual(meta.references, [{ repo: "github.com/o/lib", reason: "" }]);
		assert.equal(problems.length, 2);
	});

	it("reads the workstreams referenced by place.json id, and reports entries it can't use", () => {
		const { meta, problems } = parsePlaceFile(
			JSON.stringify({ workstreams: [{ id: "work.infra", reason: "where it runs" }, { id: "no spaces" }, "x"] }),
		);

		assert.deepEqual(meta.workstreams, [{ id: "work.infra", reason: "where it runs" }]);
		assert.equal(problems.length, 2);
	});
});

describe("fingerprintOf", () => {
	it("is the same whatever the input's key order", () => {
		const a = fingerprintOf({ kind: "skills", name: "Skills", input: { user: true, project: false } });
		const b = fingerprintOf({ kind: "skills", name: "Skills", input: { project: false, user: true } });

		assert.equal(a, b);
	});
});
