import { constant, contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { RoutineTemplates } from "../../plugins/routines/contract.server.ts";
import { LEAST } from "../../plugins/routines/contract.ts";
import { Endless, PaperAdded, Reindex, Remark } from "./contract.ts";
import { partsPlugin } from "./plugin.ts";

export default defineFacet((host) => {
	const told = new Map<string, string>();

	contribute(host, partsPlugin.id("templates"), (self) => {
		self.contribute(RoutineTemplates, [
			{
				...LEAST,
				format: "pi-routine/1",
				name: "Sum up new papers",
				about: "Reads the papers that came in and sums them up.",
				starts: [{ kind: "every", minutes: 60 }],
				prompt: "Sum up the new papers in {{folder}} for {{reader}}.",
				rounds: 1,
				blanks: [
					{ key: "folder", label: "Folder", choices: [], value: "papers", ask: false },
					{ key: "reader", label: "Reader", choices: [], value: "", ask: false },
				],
				tells: { to: "inbox", when: "news" },
			},
		]);
	});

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
