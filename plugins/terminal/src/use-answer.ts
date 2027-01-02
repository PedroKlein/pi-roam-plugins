import type { Context } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";

/** What `ask` answers about `key`, asked again for another one and every `everyMs`; nothing until then. */
export function useAnswer<T>(
	ask: ((ctx: Context) => Promise<T>) | undefined,
	key: string,
	everyMs?: number,
): T | undefined {
	const asking = useAction();
	const [found, setFound] = useState<{ readonly key: string; readonly answer: T }>();
	const canAsk = ask !== undefined;

	const look = useEffectEvent((): void => {
		if (ask !== undefined) {
			void asking.overlap(ask).then((asked) => {
				if (asked.kind === "done") {
					setFound({ key, answer: asked.value });
				}
			});
		}
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` isn't read, it says when to ask again.
	useEffect(() => {
		if (!canAsk) {
			return undefined;
		}

		look();

		const timer =
			everyMs === undefined
				? undefined
				: setInterval(() => {
						look();
					}, everyMs);

		return () => {
			clearInterval(timer);
		};
	}, [canAsk, key, everyMs]);

	return found?.key === key ? found.answer : undefined;
}
