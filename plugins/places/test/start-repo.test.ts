import assert from "node:assert/strict";
import { it } from "node:test";
import { reposNamed } from "../src/start-repo.ts";

const REPOS = ["github.com/acme/api", "github.com/acme/orders-api", "github.com/acme/site.js"];
const [API, ORDERS, SITE] = REPOS;

const cases: readonly (readonly [text: string, named: readonly (string | undefined)[]])[] = [
	["Fix the retry bug in orders-api", [ORDERS]],
	["Fix the retry bug in Orders-API.", [ORDERS]],
	["Read `api` first", [API]],
	["Look at github.com/acme/api", [API]],
	["Move site.js to api, then api again", [SITE, API]],
	["The rapid apis of api-gateway, api.example.com and my_api", []],
	["", []],
];

for (const [text, named] of cases) {
	it(`finds the repos in "${text}"`, () => {
		assert.deepEqual(reposNamed(text, REPOS), named);
	});
}
