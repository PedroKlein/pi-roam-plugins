import assert from "node:assert/strict";
import { it } from "node:test";
import { skillHeader } from "../src/skill-file.ts";

it("reads a skill's name and description from its front matter", () => {
	const text = '---\nname: go-dev\ndescription: "Idiomatic Go."\nother: x\n---\n# Body\nname: not this\n';

	assert.deepEqual(skillHeader(text), { name: "go-dev", description: "Idiomatic Go." });
});

it("answers empty fields for a file without front matter", () => {
	assert.deepEqual(skillHeader("# Just a body\n"), { name: "", description: "" });
});

it("reads a folded or literal block description", () => {
	const folded = "---\nname: rebase\ndescription: >\n  Rebase the branch.\n  Use for sync.\nother: x\n---\n";
	const literal = "---\nname: notes\ndescription: |-\n  One.\n  Two.\n---\n";

	assert.deepEqual(skillHeader(folded), { name: "rebase", description: "Rebase the branch. Use for sync." });
	assert.deepEqual(skillHeader(literal), { name: "notes", description: "One.\nTwo." });
});
