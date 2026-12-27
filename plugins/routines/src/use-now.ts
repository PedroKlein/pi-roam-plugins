import { useEffect, useState } from "react";

const LOOK_MS = 10_000;

/** The time, looked at again every few seconds, for what is said from now. */
export function useNow(): number {
	const [now, setNow] = useState(Date.now);

	useEffect(() => {
		const timer = setInterval(() => {
			setNow(Date.now());
		}, LOOK_MS);

		return () => {
			clearInterval(timer);
		};
	}, []);

	return now;
}
