import { type Action, type Owned, useAction } from "@earendil-works/pi-roam/v1/web";

/** `useAction`'s `overlap` and `error` for a read in an effect: `overlap` stays the same while the action's state changes. */
export function useOverlap(of: Owned | undefined): Pick<Action, "overlap" | "error"> {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { overlap, error } = useAction(of);

	return { overlap, error };
}
