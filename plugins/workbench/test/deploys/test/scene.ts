// What the test Pi shows of Deploys: the board of a shop.
import { BACKGROUND_CONTEXT as context, type PersonId, type SessionId, type ThingId } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import type { TestServer } from "@earendil-works/pi-roam/v1/testing";
import { BoardKind } from "../contract.ts";

interface Scene {
	readonly server: TestServer;
	readonly session: SessionId;
	readonly owner: { readonly person: PersonId };
	readonly path: (thing?: ThingId) => string;
}

interface Shown {
	readonly views: readonly { readonly title: string; readonly path: string }[];
}

export default async ({ server, session, owner, path }: Scene): Promise<Shown> => {
	const by = { kind: "person", person: owner.person } as const;

	const { thing } = await server.host.root(
		async (ctx) =>
			makeThing(
				await ctx.get(Things, {}),
				BoardKind,
				{ workspace: session, name: "Shop board", input: {}, by },
				ctx,
			),
		context,
	);

	return { views: [{ title: "Shop board", path: path(thing) }] };
};
