import { epochNow } from "@earendil-works/pi-roam/v1";
import { useEffect, useState } from "react";

/** The time now, told again every `everyMs`. */
export function useNow(everyMs: number): number {
	const [now, setNow] = useState<number>(epochNow);

	useEffect(() => {
		const timer = setInterval(() => {
			setNow(epochNow());
		}, everyMs);

		return () => {
			clearInterval(timer);
		};
	}, [everyMs]);

	return now;
}
