// What a conversation's repo reads: the things its session holds, asked with the folder it works in now.
import { withTicks } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { chord, type ExecutionEnv, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import type { Listed, Reader, ReadsKind } from "../contract.ts";
import { type Clones, clonesFor } from "./clones.ts";
import { sameRead } from "./repos-file.ts";

export type Held = HeldThing<typeof ReadsKind>;

type Context = Parameters<typeof chord>[1];
type ConversationId = Parameters<PromptSection["render"]>[0]["conversationId"];

/** Where a conversation works now: in a folder the server reads, or in a checkout with clones of its own. */
export interface Where {
	readonly at?: string;
	readonly clones?: Clones;
}

export type WhereOf = (conversation: ConversationId, context: Context) => Promise<Where>;

export async function whereAt(
	things: readonly Held[],
	{ machine, folder }: Location,
	envOf: () => Promise<ExecutionEnv | undefined>,
	context: Context,
): Promise<Where> {
	const ref = things.flatMap((held) => withTicks(held.ref, "edit") ?? [])[0];

	if (ref === undefined) {
		return {};
	}

	if (await chord(async (ctx) => ref.reaches({ machine }, ctx), context)) {
		return { at: folder };
	}

	const env = await envOf();
	const clones = env === undefined ? undefined : await clonesFor(env, folder, context);

	return clones === undefined ? {} : { clones };
}

/** The repo asked about: `by`, else the one `at` is a checkout of. */
export interface Asked {
	readonly at?: string | undefined;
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
