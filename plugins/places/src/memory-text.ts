// A workstream's memory as a text several people and agents edit at once, on the server. Each change is also written to
// the plugin's own row, which the index searches and an export reads.
import type { Ctx, PiRoamPrincipal, ThingId } from "@earendil-works/pi-roam/v1";
import { documentSource, type TextSource } from "@earendil-works/pi-roam/v1/server";
import { MEMORY_MAX, MemoryKind, MemoryText } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { PlacesStore } from "./store.ts";

/** Every workstream's memory, starting from the row an earlier version of the plugin kept. */
export const MemoryTexts = placesPlugin.textServer(MemoryKind, MemoryText, {
	maxLength: MEMORY_MAX,
	source: ({ thing, store }) => {
		const source = documentSource(store, { seed: async (ctx) => rowOf(thing, ctx) });

		return copied(source, async (text, ctx) => {
			const rows = await ctx.get(PlacesStore, {});

			try {
				await rows.setMemory({ thing, text }, ctx);
			} finally {
				rows.release();
			}
		});
	},
});

/** `source`, whose text goes to `write` after each change, one write at a time and always the newest text. */
function copied(source: TextSource, write: (text: string, ctx: Ctx<PiRoamPrincipal>) => Promise<void>): TextSource {
	let last: Promise<unknown> = Promise.resolve();

	return {
		...source,
		commit: async (step, ctx) => {
			const { result, changed } = await source.commit((current) => {
				const next = step(current);

				return { ...next, result: { result: next.result, changed: next.state.text !== current.text } };
			}, ctx);

			if (changed) {
				const writing = last
					.catch(() => undefined)
					.then(async () => write(await source.read(({ text }) => text.text.toString(), ctx), ctx));

				last = writing;
				await writing;
			}

			return result;
		},
	};
}

async function rowOf(thing: ThingId, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	const store = await ctx.get(PlacesStore, {});

	try {
		return await store.memoryOf({ thing }, ctx);
	} finally {
		store.release();
	}
}
