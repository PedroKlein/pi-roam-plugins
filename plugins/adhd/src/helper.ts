// What a session's model does for its people's attention: it finds where a thought belongs, and tells what they missed.
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitBySessionAccess } from "@earendil-works/pi-roam/v1/worker";
import { Helper, type Recap, type Sorted, type Written } from "../contract.ts";
import { mainChat } from "./main-chat.ts";
import { type Wanted, writeFrom } from "./writing.ts";

const UNSORTED: Sorted = { drawer: "unsorted", day: null };
const DRAWERS = { TODO: "todo", MESSAGE: "message", REMEMBER: "remember", UNSURE: "unsorted" } as const;
const SORTED = /^\W*(TODO|MESSAGE|REMEMBER|UNSURE)\b(?:\W+(\d{4}-\d{2}-\d{2})\b)?/;

/** Serves `Helper` in a session. */
export function serveHelper(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Helper,
		(_params, _principal, _admitted, self) => {
			const { opened, mainOf } = mainChat(self);

			const write = async (wanted: Wanted, ctx: Parameters<typeof opened>[0]): Promise<Written> => {
				const open = await opened(ctx);

				return writeFrom(open, await mainOf(open, ctx), wanted, ctx);
			};

			return {
				sort: async ({ text, today }, ctx) => sortedIn(await write({ kind: "sort", text, today }, ctx), today),
				recap: async ({ left }, ctx) => recapIn(await write({ kind: "recap", left }, ctx)),
			};
		},
		{ admit: admitBySessionAccess(Helper) },
	);
}

function sortedIn(written: Written, today: string): Sorted {
	const [, word, day] = "text" in written ? (SORTED.exec(written.text) ?? []) : [];

	if (word === undefined) {
		return UNSORTED;
	}

	const drawer = DRAWERS[word as keyof typeof DRAWERS];

	return { drawer, day: drawer === "todo" && day !== undefined && day > today ? day : null };
}

function recapIn(written: Written): Recap | null {
	const text = "text" in written ? written.text : "";
	const line = (name: string) => new RegExp(`^\\W*${name}\\W+(.+)$`, "m").exec(text)?.[1]?.trim();
	const wanted = line("WANTED");
	const since = line("SINCE");
	const waits = line("WAITS");

	if (wanted === undefined || since === undefined) {
		return null;
	}

	return { wanted, since, waits: waits === undefined || /^NOTHING\b/.test(waits) ? null : waits };
}
