// What the session's agents hold now (nearest): the tools act on the nearest workstream's memory and repos and on the
// index. A worker serves one session, so module state is that session's.
import type { IndexId, MemoryId, ReposId } from "../contract.ts";

/** The nearest held of each kind, `undefined` while none is. */
export const held: { memory: MemoryId | undefined; repos: ReposId | undefined; index: IndexId | undefined } = {
	memory: undefined,
	repos: undefined,
	index: undefined,
};
