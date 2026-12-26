// What a conversation's repo reads: the things its session holds, asked with the folder it works in now.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import type { Checked, Note, Read, ReadsKind } from "../contract.ts";
import { sameRead } from "./repos-file.ts";

export type Held = HeldThing<typeof ReadsKind>;

type Context = Parameters<typeof chord>[1];

/** A repo the conversation's repo reads, as it stands on this machine. */
export interface ReadHere {
	readonly read: Read;
	readonly checked: Checked;
	readonly notes: readonly Note[];
}

/** The repo `folder` is a checkout of (`""` for none) and what it reads; of two things that both say, the nearer's. */
export async function readsAt(
	things: readonly Held[],
	folder: string | undefined,
	context: Context,
): Promise<{ readonly by: string; readonly reads: readonly ReadHere[] }> {
	let by = "";
	const reads: ReadHere[] = [];

	for (const { ref } of folder === undefined ? [] : things.toReversed()) {
		const edit = withTicks(ref, "edit");

		if (edit === undefined || folder === undefined) {
			continue;
		}

		const told = await chord(async (ctx) => edit.told({ folder }, ctx), context);
		by = told.by;

		for (const checked of told.reads) {
			const read = edit.reads.value.find((r) => sameRead(r, checked));

			if (read !== undefined && !reads.some((other) => sameRead(other.read, read))) {
				reads.push({ read, checked, notes: edit.notes.value.filter(({ repo }) => repo === read.repo) });
			}
		}
	}

	return { by, reads };
}
