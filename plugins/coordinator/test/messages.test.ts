// Two coordinators that write to each other, each in a project of its own, with scripted models.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type KindName,
	type SessionId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { type Answer, type LiveModel, liveModel } from "./live-model.ts";
import {
	addDesk,
	answerFirst,
	as,
	chat,
	endWorld,
	must,
	newProject,
	newWorld,
	say,
	script,
	talkWith,
	type World,
} from "./world.ts";

interface Other {
	readonly folder: string;
	readonly place: WorkspaceId;
	readonly session: SessionId;
}

let model: LiveModel;
let w: World;
let search: Other;

beforeEach(async () => {
	model = await liveModel();
	w = await newWorld(model.at("home"));
	const project = await newProject(w.server, w.owner, model.at("search"), "Faster search");
	const session = await chat({ ...w, ...project }, "Coordinator");
	await addDesk(w.server, w.owner, session);
	search = { ...project, session };
});

afterEach(async () => {
	model.close();
	await endWorld(w);
	await rm(search.folder, { recursive: true, force: true });
});

const write = (to: string, message = "Does search know refunds?"): string =>
	`tools.write_coordinator(${JSON.stringify({ to, message })})`;

/** Has the coordinator of `queue` say `answers`, once the owner writes there. */
const does = async (queue: "home" | "search", ...answers: readonly Answer[]): Promise<string> => {
	const session = queue === "home" ? w.session : search.session;
	model.next(queue, ...answers);
	await say(w, session, "Go.");

	return talkWith(w, session, String(answers.at(-1)));
};

/** Answers the last message that came, once with each of `answers`. */
const reply =
	(...answers: readonly string[]): Answer =>
	(held) => {
		const message = must([...held.matchAll(/\(message ([\w-]+)\)/g)].at(-1)?.[1]);

		return script(...answers.map((answer) => `tools.answer_coordinator(${JSON.stringify({ message, answer })})`));
	};

const names = (people: unknown): readonly string[] => (people as { name: string }[]).map(({ name }) => name);

it("sends what a person let leave, in their words, and brings back one answer", async () => {
	await does("home", script(write("faster search")), "Asked.");
	assert.doesNotMatch(await does("search", "Nothing yet."), /wrote to you/);
	model.next("search", "Let me look.");
	const card = (await answerFirst(w, { text: "Does search show refunds?" })) as Record<string, unknown>;
	assert.equal(card["text"], "Does search know refunds?");
	assert.equal(card["toName"], "Faster search");
	assert.deepEqual(names(card["readers"]), [w.owner.name]);
	assert.deepEqual(card["outsiders"], []);

	const there = await talkWith(w, search.session, "Let me look.");
	assert.match(there, /The coordinator of "Home" wrote to you\. .* let it send this \(message \S+\)\./);
	assert.match(there, /<message>\nDoes search show refunds\?\n<\/message>\n.* may give work here too/);
	assert.match(await talkWith(w, w.session, "sent your message"), /Does search show refunds\?/);

	model.next("home", "Good to know.");

	const answering = await does("search", reply("Now it does.", "And more."), "Told them.");

	assert.match(answering, /ok "Sent\."\nNO .*You answered it already/);
	const back = await talkWith(w, w.session, "Good to know.");

	assert.match(
		back,
		/"Faster search" answered your message\.[\s\S]*show refunds\?[\s\S]*<answer>\nNow it does\.\n<\/answer>/,
	);

	assert.doesNotMatch(back, /And more\./);
	assert.deepEqual(w.server.errors, []);
});

it("sends nothing that people keep back", async () => {
	await does("home", script(write("Faster search")), "Asked.");
	await answerFirst(w, null);
	await talkWith(w, w.session, "was not sent: people here kept it back");
	assert.doesNotMatch(await does("search", "Nothing came."), /wrote to you/);
	assert.deepEqual(w.server.errors, []);
});

it("tells who there can't open this place, and asks before an answer reaches such people", async () => {
	await person(w.server, { name: "Carla", in: [search.place] }, context);
	await does("home", script(write("Faster search")), "Asked.");
	model.next("search", "Let me look.");
	const card = (await answerFirst(w, { text: "Hello." })) as Record<string, unknown>;
	assert.deepEqual(names(card["outsiders"]), ["Carla"]);

	await person(w.server, { name: "Dan", in: [w.place] }, context);
	assert.match(await does("search", reply("Yes."), "Asked too."), /Not sent yet\. People here now see a card/);
	model.next("home", "Good to know.");
	const back = (await answerFirst(w, { text: "Yes, since today." })) as Record<string, unknown>;
	assert.deepEqual(names(back["outsiders"]), ["Dan"]);
	assert.match(await talkWith(w, w.session, "Good to know."), /<answer>\nYes, since today\.\n<\/answer>/);
	assert.deepEqual(w.server.errors, []);
});

it("doesn't send when someone who can't open this place can read it there since", async () => {
	await does("home", script(write("Faster search")), "Asked.");
	await person(w.server, { name: "Carla", in: [search.place] }, context);
	await answerFirst(w, { text: "Hello." });
	assert.match(await talkWith(w, w.session, "was not sent"), /Carla can read it there since, but can't open Home\./);
	assert.deepEqual(w.server.errors, []);
});

it("says whether whoever sent it may give work there", async () => {
	const ben = await person(w.server, { name: "Ben", in: [w.place] }, context);
	await does("home", script(write("Faster search")), "Asked.");
	model.next("search", "Let me look.");
	await answerFirst({ ...w, owner: ben }, { text: "Hello." });
	assert.match(await talkWith(w, search.session, "Let me look."), /Ben can't give work here: ask someone here/);
	assert.deepEqual(w.server.errors, []);
});

it("keeps to the places that Roam lets write to each other, and leaves Private coordinators out", async () => {
	const secret = await newProject(w.server, w.owner, model.at("home"), "Plans");
	const hidden = await chat({ ...w, ...secret }, "Secret", { shared: false });
	await addDesk(w.server, w.owner, hidden);
	const list = "tools.list_coordinators({})";
	const before = await does("home", script(list, write("Secret"), write("Main")), "Listed.");
	assert.match(before, /ok \[\{"coordinator":"[^"]+","place":"Faster search","name":"Coordinator"\}\]/);
	assert.equal(before.match(/NO .*There is no coordinator/g)?.length, 2);

	await as(w, w.owner, async (ctx) => {
		const place = must(withTicks(await ctx.get(Workspace, { workspace: search.place }), "make"));

		await place.makeThing(
			{ kind: "pi.agent-to-agent.messages" as KindName, name: "Own", input: { disabled: [] } },
			ctx,
		);
	});

	const after = await does("home", script(list, write("Faster search")), "Listed again.");
	assert.match(after, /ok \[\]\nNO .*messages between .+ and Faster search are blocked/);
	await rm(secret.folder, { recursive: true, force: true });
	assert.deepEqual(w.server.errors, []);
});

it("answers a message also after a restart", async () => {
	await does("home", script(write("Faster search")), "Asked.");
	model.next("search", "Let me look.");
	await answerFirst(w, { text: "Hello." });
	await talkWith(w, search.session, "Let me look.");
	w.server = await w.server.restart(context);
	model.next("home", "Good to know.");
	await does("search", reply("Yes."), "Told them.");
	assert.match(await talkWith(w, w.session, "Good to know."), /<answer>\nYes\.\n<\/answer>/);
});
