import { useEffect, useState } from "react";

/** Whether `at` was less than `ms` milliseconds ago, following the clock. */
export function useRecent(at: number | undefined, ms: number): boolean {
	const [passed, setPassed] = useState<number>();

	useEffect(() => {
		if (at === undefined) {
			return undefined;
		}

		const timer = setTimeout(
			() => {
				setPassed(at);
			},
			Math.min(ms, Math.max(0, at + ms - Date.now())),
		);

		return () => {
			clearTimeout(timer);
		};
	}, [at, ms]);

	return at !== undefined && passed !== at;
}
