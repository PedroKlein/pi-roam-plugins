// Changes to a person's pets from their page.
import { type Context, uuidv7 } from "@earendil-works/pi-roam/v1";
import type { Owned } from "../contract.ts";
import type { MyPets } from "./around.ts";
import { useMemories } from "./memory.ts";
import { usePosts } from "./posts.ts";

/** Keeps a pet and answers its id: the one everyone starts with becomes the person's own. */
export function useKeeping(send: MyPets["send"]): (owned: Owned, ctx: Context) => Promise<string> {
	const posts = usePosts();
	const memories = useMemories();

	return async (owned, ctx) => {
		const id = owned.id === "" ? uuidv7() : owned.id;
		await send.keep({ ...owned, id }, ctx);

		if (id !== owned.id) {
			posts.move(owned.id, id);
			memories.move(owned.id, id);
		}

		return id;
	};
}
