// Archived threads on the server: finished ones leave everyone's lists, and come back when there is more to do.
import {
	ArchivedList,
	allow,
	constant,
	deny,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { type OnShelf, Shelf } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { isAmong, saidOf } from "./run.ts";
import { isAsking, isWorking, placed, type ServerCtx } from "./standing.ts";
import { startFolder, worksHere } from "./start-folder.ts";
import { Store, type ThreadRow } from "./store.ts";
import { hasUnmerged } from "./unmerged.ts";

const KEPT = 1000;
const LISTED = 100;

export function serveShelf(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Shelf,
		({ session: own }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);

			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, given: ServerCtx): Promise<T> =>
				runtime.value.host.root(work, given);

			return {
				archive: async ({ sessions, said }, given) =>
					asServer(async (ctx) => {
						const names: string[] = [];
						for (const session of sessions) {
							const row = await mine(own, session, ctx);
							const name = (await placed(session, ctx))?.name;

							if (name !== undefined) {
								if (await isWorking(row, ctx)) {
									throw invalid("args", `"${name}" works now. Archive it once it has reported.`);
								}

								if (await isAsking(runtime.value, session, ctx)) {
									throw invalid("args", `"${name}" waits for a person's answer.`);
								}

								if (
									row.folder !== "" &&
									(!(await worksHere(session, ctx)) || (await hasUnmerged(row.folder)))
								) {
									await needWords(name, session, own, said, ctx);
								}

								names.push(name);
							}
						}

						const place = await placeOf(own, ctx);

						for (const session of sessions) {
							await setArchived(place, session, true, ctx);
						}

						return { names };
					}, given),
				bringBack: async ({ session }, given) =>
					asServer(async (ctx) => {
						const { folder } = await mine(own, session, ctx);
						const here = await placed(session, ctx);

						if (here !== undefined) {
							return { name: here.name, broughtBack: false };
						}

						const place = await placeOf(own, ctx);

						if (folder !== "") {
							await startFolder(folder, place, own, ctx);
						}

						await setArchived(place, session, false, ctx);

						return { name: (await placed(session, ctx))?.name ?? "", broughtBack: true };
					}, given),
				archived: async (_args, given) => asServer(async (ctx) => onShelf(runtime.value, own, ctx), given),
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? allow({})
						: deny("only a coordinator's own session archives its threads"),
				),
		},
	);
}

/** Refuses unless `said` is what a person wrote since the thread reported. */
async function needWords(
	name: string,
	session: SessionId,
	coordinator: SessionId,
	said: string,
	ctx: ServerCtx,
): Promise<void> {
	if (said === "") {
		throw invalid(
			"args",
			`"${name}" has work that isn't merged, or works where that can't be checked. Leave it for a person to look at. ` +
				"Only if they said since its last report that this work is fine or to archive it, give their words in `said`.",
		);
	}

	if (!isAmong(said, await saidOf(session, coordinator, ctx))) {
		throw invalid("args", `No person wrote that here since "${name}" last reported. Leave it, or ask them.`);
	}
}

async function mine(coordinator: SessionId, session: SessionId, ctx: ServerCtx): Promise<ThreadRow> {
	const row = await (await ctx.get(Store, {})).thread({ session }, ctx);

	if (row?.coordinator !== coordinator) {
		throw invalid("args", "That isn't one of your threads.");
	}

	return row;
}

async function placeOf(session: SessionId, ctx: ServerCtx): Promise<WorkspaceId> {
	const place = (await placed(session, ctx))?.parent;

	if (place === undefined || place === null) {
		throw invalid("args", "The coordinator's session is archived.");
	}

	return place;
}

async function setArchived(place: WorkspaceId, session: SessionId, archived: boolean, ctx: ServerCtx): Promise<void> {
	const move = withTicks(await ctx.get(Workspace, { workspace: place }), "move");
	await move?.archiveWorkspace({ workspace: session, archived }, ctx);
}

/** The archived threads of `coordinator`, the last heard of first. */
async function onShelf(runtime: ServerRuntime, coordinator: SessionId, ctx: ServerCtx): Promise<OnShelf[]> {
	const things = await ctx.get(Things, {});
	const { items } = await (await ctx.get(Store, {})).threads.all.page({}, KEPT, ctx);
	const own = items.filter((row) => row.coordinator === coordinator);
	const known = await things.archivedOf({ workspaces: own.map(({ session }) => session) }, ctx);
	const archived = new Set<string>(known.flatMap((each) => (each.archived ? [each.workspace] : [])));
	const names = await namesBeside(runtime, coordinator, ctx);

	return own
		.filter(({ session }) => archived.has(session))
		.toSorted((a, b) => b.heardAt - a.heardAt)
		.slice(0, LISTED)
		.map(({ session, task, repo, branch, folder }) => ({
			session,
			name: names.get(session) ?? "",
			task,
			repo,
			branch,
			folder,
		}));
}

/** What the archived sessions beside `coordinator` are called. Only a person may list them: Pi's owner. */
async function namesBeside(
	runtime: ServerRuntime,
	coordinator: SessionId,
	given: ServerCtx,
): Promise<ReadonlyMap<string, string>> {
	const workspace = await placeOf(coordinator, given);
	const person = await (await given.get(Things, {})).owner({}, given);

	return runtime.host.root(
		async (ctx) => {
			const shelf = await ctx.get(ArchivedList, { workspace, screen: coordinatorPlugin.id("shelf") });
			const list = await shelf.list.watch(ctx);
			list.start(async () => Promise.resolve());

			try {
				while (list.value.moreAfter && list.value.rows.length < KEPT) {
					await shelf.more(ctx);
				}

				return new Map<string, string>(list.value.rows.map((row) => [row.workspace, row.name]));
			} finally {
				await list.stop();
			}
		},
		given,
		{ principal: { kind: "person", person, name: "" } },
	);
}
