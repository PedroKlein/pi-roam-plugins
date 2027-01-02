// Pi goes on when a terminal ends or prints something, on a real worker with a scripted model.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { until } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import type { App } from "../contract.ts";
import { ORDERS } from "./machine.ts";
import { type World, world } from "./world.ts";

const DEPLOY: App = {
	id: "deploy",
	name: "Deploy",
	command: "echo pushing the image; sh -c 'sleep 2; exit 3'",
	shows: "beside",
	tells: true,
	agents: true,
};

let w: World;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => {
	await w.close();
});

describe("a terminal Pi waits for", () => {
	it("wakes Pi with the exit code and the last lines", async () => {
		const { as, open, hears } = await w.session({ answers: ["The deploy failed."] });
		const terminal = await open("Deploy");

		await as(async (runner, ctx) => runner.run({ terminal, command: DEPLOY.command, wait: {} }, ctx));

		assert.deepEqual(await waiting(as), ["Deploy"]);
		const heard = await hears(/The deploy failed\./);
		assert.match(heard, /"exitCode":3/);
		assert.match(heard, /pushing the image/);
		assert.deepEqual(await waiting(as), []);
	});

	it("wakes Pi already when it prints something, and again at the end", async () => {
		const { as, open, hears } = await w.session({ answers: ["It is up.", "It stopped."] });
		const terminal = await open("Dev server");

		await as(async (runner, ctx) => {
			const wait = { pattern: "ready on" };
			await runner.run({ terminal, command: "echo ready on $((8000+80)); sleep 4", wait }, ctx);
		});

		assert.match(await hears(/It is up\./), /"printed":"ready on 8080"/);
		assert.deepEqual(await waiting(as), ["Dev server"]);
		assert.match(await hears(/It stopped\./), /"exitCode":0/);
	});

	it("no longer wakes Pi once someone stops the waiting", async () => {
		const { as, open, ended, hears, say } = await w.session({ answers: ["Only you spoke."] });
		const terminal = await open("Tests");

		await as(async (runner, ctx) => {
			await runner.run({ terminal, command: "sleep 2", wait: {} }, ctx);
			const [wait] = await until(runner.waits, () => true, ctx);
			assert.ok(wait);
			await runner.stopWaiting({ id: wait.id }, ctx);
		});

		assert.equal(await ended(terminal), 0);
		await new Promise((resolve) => setTimeout(resolve, 2500));
		await say("Hello");
		assert.doesNotMatch(await hears(/Only you spoke\./), /terminal\.went/);
	});
});

describe("an agent", () => {
	it("starts only the apps people let it start, and hears when they end", async () => {
		const start = (name: string) =>
			callAnswer("codemode", { code: `return await tools.${START}({ name: "${name}" })` });

		const session = await w.session({
			answers: [start("lazygit"), start("Deploy"), "I wait for it.", "It ended."],
		});

		await w.save(DEPLOY);
		await session.say("Deploy it");

		const heard = await session.hears(/It ended\./);
		assert.match(heard, /You may start no app named lazygit/);
		assert.match(heard, /"exitCode":3/);
	});

	it("hears when a command in a shell that stays is over", async () => {
		const code = [
			`await tools.pi__terminals__tools__open({ name: "tests", command: "sh -c 'echo 12 passed; sleep 4'" });`,
			`return await tools.pedroklein__terminal__apps__wait({ window: "tests" })`,
		].join("\n");

		const session = await w.session({ answers: [callAnswer("codemode", { code }), "I wait.", "They passed."] });
		await session.say("Run the tests");

		const heard = await session.hears(/They passed\./);
		assert.match(heard, /"exitCode":null/);
		assert.match(heard, /12 passed/);
	});

	it("hears a line of a terminal that printed thousands before", async () => {
		const code = [
			`const command = "seq 3000; sleep 4; echo ready on $((8000+80)); sleep 9";`,
			`await tools.pi__terminals__tools__open({ name: "dev", command });`,
			`return await tools.pedroklein__terminal__apps__wait({ window: "dev", pattern: "ready on \\\\d" })`,
		].join("\n");

		const session = await w.session({ answers: [callAnswer("codemode", { code }), "I wait.", "It is up."] });
		await session.say("Start it");

		assert.match(await session.hears(/It is up\./), /"printed":"ready on 8080"/);
	});

	it("starts an app of another repo in that repo", async () => {
		const code = `return await tools.${START}({ name: "Where" })`;
		const session = await w.session({ answers: [callAnswer("codemode", { code }), "Started.", "Seen."] });
		await w.save({ ...DEPLOY, id: "where", name: "Where", command: "pwd", repo: ORDERS });
		await session.say("Go");

		assert.ok((await session.hears(/Seen\./)).includes(w.machine.orders));
	});
});

const START = "pedroklein__terminal__apps__start";

type As = Awaited<ReturnType<World["session"]>>["as"];

async function waiting(as: As): Promise<string[]> {
	return as(async (runner, ctx) => (await until(runner.waits, () => true, ctx)).map(({ name }) => name));
}
