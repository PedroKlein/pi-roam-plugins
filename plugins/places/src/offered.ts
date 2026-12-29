import type { Ctx, FacetHost, PiRoamPrincipal, Static } from "@earendil-works/pi-roam/v1";
import { type RepoSource, RepoSources, WorkstreamRepos } from "../contract.server.ts";
import type { OfferedRepos } from "../contract.ts";
import { livePlace } from "./roam.ts";
import { PlacesStore } from "./store.ts";

const ANSWER_MS = 10_000;
const SHOWN = 30;

/** What each source has for `query`, or why it can't say: one that fails or hangs doesn't hold back the others. */
export async function offeredRepos(
	sources: readonly RepoSource[],
	query: string,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Static<typeof OfferedRepos>[]> {
	return Promise.all(
		sources.map(async ({ name, find }) => {
			try {
				const found = await inTime(find(query, ctx));

				return {
					source: name,
					repos: found.slice(0, SHOWN).map(({ identity, description }) => ({ identity, description })),
					problem: "",
				};
			} catch (error) {
				return { source: name, repos: [], problem: error instanceof Error ? error.message : String(error) };
			}
		}),
	);
}

async function inTime<T>(work: Promise<T>): Promise<T> {
	const { promise, reject } = Promise.withResolvers<never>();

	const timer = setTimeout(() => {
		reject(new Error("no answer"));
	}, ANSWER_MS);

	try {
		return await Promise.race([work, promise]);
	} finally {
		clearTimeout(timer);
	}
}

export function serveOffered(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(RepoSources, { compose: (table) => table.map(({ value }) => value) });

	host.serve(WorkstreamRepos, () => ({
		of: async ({ session }, ctx) => {
			const rows = await (await ctx.get(PlacesStore, {})).all({}, ctx);

			for (let at: string = session; at !== ""; at = (await livePlace(at, ctx))?.parent ?? "") {
				const row = rows.find(({ workspace, kind }) => workspace === at && kind === "workstream");

				if (row !== undefined) {
					return [...row.repos];
				}
			}

			return [];
		},
		all: async (_args, ctx) => [
			...new Set((await (await ctx.get(PlacesStore, {})).all({}, ctx)).flatMap(({ repos }) => repos)),
		],
	}));
}
