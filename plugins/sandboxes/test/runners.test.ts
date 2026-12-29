// Sandboxes on another computer: the same work through a runner, and what happens as its connection breaks.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ContainerPart } from "../contract.server.ts";
import { invited, type Net, netTo, type Runner, says, seesRunner, startRunner, withRunners } from "./runner.ts";
import {
	containersOf,
	docker,
	endWorld,
	git,
	later,
	newWorld,
	restart,
	runs,
	say,
	skip,
	startAt,
	talkWith,
	until,
	type World,
	withBox,
} from "./world.ts";

const NAME = "office-vm";

let w: World | undefined;
let net: Net | undefined;
let runner: Runner | undefined;

afterEach(async () => {
	globalThis.containerParts = undefined;

	if (w !== undefined) {
		await endWorld(w);
		w = undefined;
	}

	await runner?.stop();
	net?.close();
	runner = undefined;
	net = undefined;
});

/** A Pi whose sandbox is on a connected runner. */
async function connected(...[script, change = {}]: Parameters<typeof newWorld>) {
	const at = await newWorld(script, { ...change, runner: NAME });
	w = at;
	net = await netTo(() => at.server);
	runner = await startRunner(net.address, NAME, await invited(at));
	await seesRunner(at, NAME, ({ docker: version }) => version !== "");

	return { at, net, runner };
}

const stateOf = async (at: World, session: SessionId): Promise<string> =>
	withBox(at, session, async ({ now }) => Promise.resolve(now.value.state));

it("works on a runner as on this device, and brings the work back", { skip }, async () => {
	let updates = 0;

	const part: ContainerPart = {
		name: "Tokens",
		variables: { REGISTRY: "example" },
		update: async ({ shell }) => {
			updates += 1;
			await shell("cat > /etc/token", [], { input: "secret" });
		},
	};

	globalThis.containerParts = [part];

	const { at } = await connected(
		[
			runs(
				"cat /etc/alpine-release /etc/token; echo $REGISTRY; pwd; cat .env.test; head -c 3000000 /dev/zero | wc -c",
			),
			runs("head -c 4000000 /dev/urandom > big.bin; git add big.bin; git commit -qm 'Add big'; echo x > left.txt"),
			"Done.",
		],
		{ also: [".env.test"], setup: "touch /etc/ready", start: "echo started > /tmp/started" },
	);

	const session = await startAt(at, at.code);
	await say(at, session, "Go");
	const talk = await talkWith(at, session, "Done.");
	assert.match(talk, /\d+\.\d+\.\d+\nsecretexample\n\/work\/webshop\nKEY=test\n3000000/u);
	assert.equal(updates, 1);
	const seen = await withBox(at, session, async (box, ctx) => box.look({}, ctx));
	assert.equal(seen.commits, 1);
	const { branch } = await withBox(at, session, async (box, ctx) => box.bringBack({}, ctx));
	assert.equal(git(at.code, "cat-file", "-s", `${branch}:big.bin`), "4000000");
	assert.equal(git(at.code, "show", `${branch}:left.txt`), "x");
	assert.equal((await seesRunner(at, NAME, ({ sandboxes }) => sandboxes === 1)).isConnected, true);
	await later(at, 0);
	await later(at, 31);
	assert.equal(containersOf(session), "");
	assert.equal(await stateOf(at, session), "stopped");
	assert.deepEqual(at.server.errors, []);
});

it("keeps a command going while the connection is broken", { skip }, async () => {
	const { at, net: link } = await connected([
		runs("touch /tmp/begun; for i in 1 2 3 4 5 6 7 8 9 10 11 12; do echo tick $i; sleep 1; done"),
		"Done.",
	]);

	const session = await startAt(at, at.code);
	await say(at, session, "Count");
	await until(() => containersOf(session) !== "" && hasFile(session, "/tmp/begun"));
	link.setCut(true);
	await seesRunner(at, NAME, ({ isConnected }) => !isConnected);
	assert.equal(await stateOf(at, session), "away");
	await setTimeout(5000);
	link.setCut(false);
	const talk = await talkWith(at, session, "Done.");
	assert.match(talk, /tick 1\n(tick \d+\n)+tick 12/u);
	assert.equal(await stateOf(at, session), "running");
});

it("goes on after Pi restarts, and after the runner does", { skip }, async () => {
	const { at, runner: program } = await connected([
		runs("echo one > one.txt"),
		"First.",
		runs("cat one.txt; echo two > two.txt"),
		"Second.",
		runs("cat one.txt two.txt"),
		"Third.",
	]);

	const session = await startAt(at, at.code);
	await say(at, session, "One");
	await talkWith(at, session, "First.");
	const container = containersOf(session);
	await restart(at);
	await say(at, session, "Two");
	await talkWith(at, session, "Second.");
	await program.stop();
	await seesRunner(at, NAME, ({ isConnected }) => !isConnected);
	program.again();
	await seesRunner(at, NAME, ({ isConnected }) => isConnected);
	await say(at, session, "Three");
	assert.match(await talkWith(at, session, "Third."), /one\ntwo/u);
	assert.equal(containersOf(session), container);
});

it("lets a runner in only with a code nobody used, or with its token", { skip }, async () => {
	const { at, net: link, runner: known } = await connected([]);
	const wrong = await startRunner(link.address, "other", "0000-0000-0000-0000-0000");
	await says(wrong, "its code is wrong, used or too old");
	await wrong.stop();
	const code = await invited(at);
	const second = await startRunner(link.address, "second", code);
	await seesRunner(at, "second", ({ isConnected }) => isConnected);
	await second.stop();
	const third = await startRunner(link.address, "third", code);
	await says(third, "its code is wrong, used or too old");
	await third.stop();
	// Another computer can't take the place of a known one by its name.
	const thief = await startRunner(link.address, NAME, await invited(at));
	await says(thief, "another computer is connected as office-vm");
	await thief.stop();
	await withRunners(at, async (runners, ctx) => runners.remove({ name: NAME }, ctx));
	await says(known, "its code is wrong, used or too old");
});

it("says that its runner isn't connected, and works once it is back", { skip }, async () => {
	const { at, net: link } = await connected([runs("echo one > one.txt"), "First.", runs("cat one.txt"), "Second."]);
	const session = await startAt(at, at.code);
	await say(at, session, "One");
	await talkWith(at, session, "First.");
	await withRunners(at, async (runners, ctx) => runners.remove({ name: NAME }, ctx));
	assert.equal(await stateOf(at, session), "away");

	await assert.rejects(
		withBox(at, session, async (box, ctx) => box.look({}, ctx)),
		/office-vm isn't connected/u,
	);

	await runner?.stop();
	runner = await startRunner(link.address, NAME, await invited(at));
	await seesRunner(at, NAME, ({ isConnected }) => isConnected);
	await say(at, session, "Two");
	assert.match(await talkWith(at, session, "Second."), /one/u);
	assert.equal(await stateOf(at, session), "running");
});

const hasFile = (session: SessionId, file: string): boolean => {
	try {
		docker("exec", containersOf(session), "test", "-e", file);

		return true;
	} catch {
		return false;
	}
};
