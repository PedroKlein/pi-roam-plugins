// What a session's model does for its people's attention: it finds where a thought belongs, and tells what they missed
// or where the session stands.
import type { FacetHost, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitBySessionAccess } from "@earendil-works/pi-roam/v1/worker";
import { Helper, type Recap, type Sorted, type Standing, type Written } from "../contract.ts";
import { mainChat } from "./main-chat.ts";
import { type Wanted, writeFrom } from "./writing.ts";

const LINE_MAX = 1000;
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
				stand: async (_args, ctx) => {
					const written = await write({ kind: "stand" }, ctx);

					return standingIn("error" in written ? await write({ kind: "stand" }, ctx) : written);
				},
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
	const wanted = lineOf(written, "WANTED");
	const since = lineOf(written, "SINCE");
	const waits = lineOf(written, "WAITS");

	if (wanted === undefined || since === undefined) {
		return null;
	}

	return { wanted, since, waits: waits === undefined || /^NOTHING\b/.test(waits) ? null : waits };
}

function standingIn(written: Written): Standing | null {
	const wanted = lineOf(written, "WANTED");
	const stands = lineOf(written, "STANDS");

	return wanted === undefined || stands === undefined
		? null
		: { wanted: wanted.slice(0, LINE_MAX), stands: stands.slice(0, LINE_MAX) };
}

function lineOf(written: Written, name: string): string | undefined {
	return "text" in written ? new RegExp(`^\\W*${name}\\W+(.+)$`, "m").exec(written.text)?.[1]?.trim() : undefined;
}
