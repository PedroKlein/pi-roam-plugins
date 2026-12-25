import assert from "node:assert/strict";
import { it } from "node:test";
import { skillHeader } from "../src/skill-file.ts";

it("reads a skill's name and description from its front matter", () => {
	const text = '---\nname: go-dev\ndescription: "Idiomatic Go."\nother: x\n---\n# Body\nname: not this\n';

	assert.deepEqual(skillHeader(text), { name: "go-dev", description: "Idiomatic Go.", manual: false });
});

it("marks a skill only the person asks for", () => {
	const text = "---\nname: brew\ndescription: File one.\ndisable-model-invocation: true\n---\n";

	assert.deepEqual(skillHeader(text), { name: "brew", description: "File one.", manual: true });
});

it("answers empty fields for a file without front matter", () => {
	assert.deepEqual(skillHeader("# Just a body\n"), { name: "", description: "", manual: false });
});
