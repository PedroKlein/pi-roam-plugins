// What a conversation's repo reads: the things its session holds, asked with the folder it works in now.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import type { Listed, Reader, ReadsKind } from "../contract.ts";
import { sameRead } from "./repos-file.ts";

export type Held = HeldThing<typeof ReadsKind>;

type Context = Parameters<typeof chord>[1];

/** The repo asked about: `by`, else the one `at` is a checkout of. */
export interface Asked {
	readonly at: string | undefined;
	readonly by?: string | undefined;
}

/** A repo that is read, and the thing that says so. */
export interface ReadHere {
	readonly listed: Listed;
	readonly held: Held;
}

export interface ReadsHere extends Omit<Reader, "reads"> {
	readonly reads: readonly ReadHere[];
}

/** What the repo asked about reads (`by` is `""` for none), each with the thing that says so: of two, the nearer. */
export async function readsAt(things: readonly Held[], { at, by }: Asked, context: Context): Promise<ReadsHere> {
	let reader: Omit<Reader, "reads"> = { by: by ?? "" };
	const reads: ReadHere[] = [];

	for (const held of at === undefined && by === undefined ? [] : things.toReversed()) {
		const edit = withTicks(held.ref, "edit");

		if (edit === undefined) {
			continue;
		}

		const { reads: told, ...rest } = await chord(
			async (ctx) => edit.told({ ...(at !== undefined && { at }), ...(by !== undefined && { by }) }, ctx),
			context,
		);

		reader = { ...rest, ...(reader.file !== undefined && { file: reader.file }) };

		for (const listed of told) {
			if (!reads.some((other) => sameRead(other.listed.read, listed.read))) {
				reads.push({ listed, held });
			}
		}
	}

	return { ...reader, reads };
}
