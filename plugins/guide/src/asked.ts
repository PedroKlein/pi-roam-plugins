// What Guide's server answers about a part of the page, asked as the part shows.
import type { Ctx } from "@earendil-works/pi-roam/v1";
import { useAction, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";

/**
 * What `ask` answers, asked again when `about` changes and not at all without one: `undefined` until it has, `null` when
 * it failed.
 */
export function useAsked<T>(ask: (ctx: Ctx) => Promise<T>, about: string | undefined): T | null | undefined {
	const host = useHost();
	const action = useAction();
	const [answer, setAnswer] = useState<T | null>();

	const start = useEffectEvent(() => {
		void action
			.overlap(async (context) => host.root(ask, context))
			.then((asked) => {
				setAnswer(asked.kind === "done" ? asked.value : null);
			});
	});

	useEffect(() => {
		if (about !== undefined) {
			start();
		}
	}, [about]);

	return answer;
}
