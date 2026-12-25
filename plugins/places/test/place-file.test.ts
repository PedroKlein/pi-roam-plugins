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

		assert.deepEqual(meta, { repos: [], model: { model: "m", thinking: "medium" } });
		assert.equal(problems.length, 3);
	});
});

describe("fingerprintOf", () => {
	it("is the same whatever the input's key order", () => {
		const a = fingerprintOf({ kind: "skills", name: "Skills", input: { user: true, project: false } });
		const b = fingerprintOf({ kind: "skills", name: "Skills", input: { project: false, user: true } });

		assert.equal(a, b);
	});
});
