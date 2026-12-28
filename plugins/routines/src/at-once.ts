// Whether the runs of a routine may go on at the same time.
import type { Draft } from "../contract.ts";

/** Whether its agents would change the same files at the same time. A command says itself what it changes. */
export const clashes = ({ atOnce = 1, apart, room, command, level }: Draft): boolean =>
	atOnce > 1 && apart !== true && room === undefined && command === undefined && level !== "read";
