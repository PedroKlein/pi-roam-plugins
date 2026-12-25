import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cloneUrlOf, identityOf } from "../src/identity.ts";

describe("identityOf", () => {
	it("reads https, ssh and scp-like URLs and plain identities", () => {
		for (const text of [
			"https://github.com/PedroKlein/duto-ai",
			"https://github.com/PedroKlein/duto-ai.git",
			"https://github.com/PedroKlein/duto-ai/",
			"ssh://git@github.com/PedroKlein/duto-ai.git",
			"git@github.com:PedroKlein/duto-ai.git",
			"github.com/PedroKlein/duto-ai",
			"  github.com/PedroKlein/duto-ai  ",
		]) {
			assert.equal(identityOf(text), "github.com/PedroKlein/duto-ai", text);
		}
	});

	it("keeps an enterprise host", () => {
		assert.equal(identityOf("git@github.tools.sap:org/repo.git"), "github.tools.sap/org/repo");
	});

	it("refuses what isn't a repo", () => {
		for (const text of ["", "duto-ai", "PedroKlein/duto-ai", "https://github.com/PedroKlein", "a b/c/d"]) {
			assert.equal(identityOf(text), undefined, text);
		}
	});

	it("gives the SSH URL repos clone takes", () => {
		assert.equal(cloneUrlOf("github.concur.com/strat/kms-operator"), "git@github.concur.com:strat/kms-operator.git");
	});
});
