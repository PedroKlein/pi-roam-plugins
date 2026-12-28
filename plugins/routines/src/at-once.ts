import type { Draft } from "../contract.ts";
import { hasAgent, mostOf } from "./doing.ts";

/** Whether its agents would change the same files at the same time. A command says itself what it changes. */
export const clashes = (draft: Draft): boolean =>
	(draft.atOnce ?? 1) > 1 && draft.apart !== true && hasAgent(draft) && mostOf(draft) !== "read";
