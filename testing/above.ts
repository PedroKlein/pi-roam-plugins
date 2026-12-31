// A thing in a place above a session, as on a workstream, whose sessions' agents hold it from there.
import { BACKGROUND_CONTEXT as context, type ThingId, viewer, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { owner, type TestHarness, type TestServer } from "@earendil-works/pi-roam/v1/testing";

type AnyThingKind = Parameters<typeof makeThing>[1];

/** Makes one that needs no input, and waits until the session's agents hold it. */
export async function makeAbove(t: TestServer, h: TestHarness, Kind: AnyThingKind): Promise<ThingId> {
	const { person } = await owner(t, context);

	const thing = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person } as const;

		return (
			await makeThing(things, Kind, { workspace: await things.pi({}, ctx), name: "Shared", input: {}, by }, ctx)
		).thing;
	}, context);

	await h.held(thing, () => true, context);

	return thing;
}

/** Lets the session's agents only look, at the session and at what they hold through it. */
export async function onlyLook(t: TestServer, h: TestHarness): Promise<void> {
	await t.host.root(async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace: h.workspace }), "share");
		await share?.setRole({ party: { kind: "agent", session: h.session }, role: viewer }, ctx);
	}, context);
}
