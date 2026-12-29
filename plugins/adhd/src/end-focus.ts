import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useDesk } from "./desk-here.ts";
import { type FocusHere, useFocus, useParking } from "./focus-here.ts";
import { openPickUp } from "./focus-routes.ts";
import { textOf } from "./parts.ts";

/** Ends the focus, with its goal done or not, and brings back what was parked. */
export function useEndFocus({ goal }: FocusHere): {
	readonly end: (isReached: boolean) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
} {
	const [, set] = useFocus();
	const desk = useDesk();
	const parking = useParking();
	const ending = useAction();

	const end = async (isReached: boolean) => {
		const done = await ending.run(async (context) => {
			if (isReached) {
				await desk?.send.finish({ id: goal.id, done: true }, context);
			}

			await set(null, context);
		});

		if (done.kind === "done" && (parking?.parked.length ?? 0) > 0) {
			openPickUp(isReached ? { reached: textOf(goal.parts) } : {});
		}
	};

	return { end, pending: ending.pending, error: ending.error };
}
