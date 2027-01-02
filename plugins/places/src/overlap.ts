import { type Action, type Owned, useAction } from "@earendil-works/pi-roam/v1/web";
import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

type Overlap = Action["overlap"];
type ReadCtx = Parameters<Parameters<Overlap>[0]>[0];

/** `useAction`'s `overlap` and `error` for a read in an effect: `overlap` stays the same while the action's state changes. */
export function useOverlap(of: Owned | undefined): Pick<Action, "overlap" | "error"> {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { overlap, error } = useAction(of);

	return { overlap, error };
}

/** What `read` answers with the tick `can`, asked again when `changed` does; `undefined` while it loads or without the tick. */
export function useRead<Tick, T>(
	of: Owned | undefined,
	can: Tick | undefined,
	read: (can: Tick, ctx: ReadCtx) => Promise<T>,
	changed = "",
): {
	readonly value: T | undefined;
	readonly error: string | undefined;
	readonly setValue: Dispatch<SetStateAction<T | undefined>>;
} {
	const { overlap, error } = useOverlap(of);
	const [value, setValue] = useState<T | undefined>(undefined);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `read` is another function each time, and `changed` says when to read again.
	useEffect(() => {
		let live = true;

		if (can !== undefined) {
			void overlap(async (ctx) => read(can, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setValue(() => result.value);
				}
			});
		}

		return () => {
			live = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps -- as above
	}, [overlap, can, changed]);

	return { value, error, setValue };
}
