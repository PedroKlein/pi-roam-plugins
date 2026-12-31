// An explainer's parts as one reads them: each before the ones that say more about it.
import type { Piece } from "../contract.ts";

/** Those directly under `piece`, or those that stand alone. */
export function under(pieces: readonly Piece[], piece?: string): readonly Piece[] {
	return pieces.filter((each) => each.under?.piece === piece);
}

export interface Listed {
	readonly piece: Piece;
	readonly depth: number;
}

export function inOrder(pieces: readonly Piece[], piece?: string, depth = 0): readonly Listed[] {
	return under(pieces, piece).flatMap((each) => [{ piece: each, depth }, ...inOrder(pieces, each.id, depth + 1)]);
}

/** Those that came with the newest round, to an explainer that was there before. */
export function newIn(pieces: readonly Piece[]): readonly Piece[] {
	const newest = Math.max(1, ...pieces.map(({ round }) => round));

	return newest === 1 ? [] : pieces.filter(({ madeRound }) => madeRound === newest);
}
