import { constant, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { Endless, PaperAdded, Reindex, Remark } from "./contract.ts";

export default defineFacet((host) => {
	const told = new Map<string, string>();

	thingServer(host, Remark, { implement: () => ({}) });

	thingServer(host, PaperAdded, {
		implement: () => ({
			label: () => constant("A paper is added"),
			look: async ({ now }) =>
				Promise.resolve({
					starts: [{ key: "paper-7", title: "Paper 7 was added", text: "papers/7.pdf" }],
					again: now + 1000,
				}),
		}),
	});

	thingServer(host, Reindex, {
		implement: () => ({
			label: () => constant("Reindex"),
			begin: async ({ run, text }) => {
				told.set(run, text);

				return Promise.resolve({ session: null });
			},
			follow: async ({ run }) =>
				Promise.resolve({ state: "done", note: `Indexed ${told.get(run) ?? "all"}`, cost: 0 }),
			halt: async () => Promise.resolve(null),
		}),
	});

	thingServer(host, Endless, {
		implement: () => ({
			label: () => constant("Go on for ever"),
			begin: async () => Promise.resolve({ session: null }),
			follow: async () => Promise.resolve({ state: "running", note: "", cost: 2 }),
			halt: async () => Promise.resolve(null),
		}),
	});
});
