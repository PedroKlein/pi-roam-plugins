// Where the person told each pet to be.
import { type Post, Posts } from "../contract.ts";
import { type PerPet, usePerPet } from "./per-pet.ts";

export function usePosts(): PerPet<Post> {
	return usePerPet<Post>(
		Posts,
		(pet) => ({ pet, over: false, stays: false }),
		({ over, stays, at, without = [], busy }) =>
			!over && !stays && at === undefined && without.length === 0 && busy === undefined,
	);
}
