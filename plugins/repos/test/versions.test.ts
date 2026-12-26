import assert from "node:assert/strict";
import { it } from "node:test";
import { otherVersion, rangesInGoMod, rangesInPackageJson } from "../src/versions.ts";

for (const [read, ranges, other] of [
	["v1.12.0", ["1.12.0"], undefined],
	["v1.12.0", ["1.13.0"], "1.13.0"],
	["v1.12.0", ["^1.10.0"], undefined],
	["v1.12.0", ["^1.13.0"], "1.13.0"],
	["v2.0.0", ["^1.13.0"], "1.13.0"],
	["v0.4.0", ["^0.3.0"], "0.3.0"],
	["v1.12.3", ["~1.12.0"], undefined],
	["v1.13.0", ["~1.12.0"], "1.12.0"],
	["v3.0.0", [">=1.12.0"], undefined],
	["ui@1.2.0", ["1.2.0"], undefined],
	["v1.12.0", ["1.10.0", "^1.10.0"], undefined],
	["v1.12.0", [], undefined],
	["v1.12.0", ["workspace:*"], undefined],
	["4f2a9c1", ["1.12.0"], undefined],
] as const) {
	it(`${read} read, ${ranges.join(" and ") || "nothing"} asked for: ${other ?? "fits"}`, () => {
		assert.equal(otherVersion(read, ranges), other);
	});
}

it("finds a package in every kind of dependencies", () => {
	const text = JSON.stringify({
		peerDependencies: { lib: "^1.0.0" },
		devDependencies: { lib: "1.0.0", other: "2.0.0" },
	});

	assert.deepEqual(rangesInPackageJson(text, "lib"), ["1.0.0", "^1.0.0"]);
	assert.deepEqual(rangesInPackageJson("{ broken", "lib"), []);
});

it("finds a repo's modules in a go.mod, not those of a repo whose name starts the same", () => {
	const text = `module example.com/shop

require github.com/Acme/lib/v2 v2.1.0

require (
	github.com/acme/lib/sub v0.3.0 // indirect
	github.com/acme/library v9.0.0
)
`;

	assert.deepEqual(rangesInGoMod(text, "github.com/acme/lib"), ["v2.1.0", "v0.3.0"]);
});
