// What the session's agents hold now (nearest): the tools act on the nearest workstream's memory and repos and on the
// index. A worker serves one session, so module state is that session's.
import type { IndexId, MemoryId, ReposId } from "../contract.ts";

/** The nearest workstream's memory, with its text as the agents last saw it: what they rewrite it from. */
interface HeldMemory {
	readonly thing: MemoryId;
	readonly workstream: string;
	shown: string;
}

/** The nearest held of each kind, `undefined` while none is. */
export const held: { memory: HeldMemory | undefined; repos: ReposId | undefined; index: IndexId | undefined } = {
	memory: undefined,
	repos: undefined,
	index: undefined,
};
