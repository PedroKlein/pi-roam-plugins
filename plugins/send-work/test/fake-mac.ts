// A Mac's commands, in a folder first on PATH: `swiftc` leaves a stand-in for the app, which writes down what it is told
// and says what the test has it say; `open` writes down how it was called.
import { appendFile, chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { MacEvent, MacTold } from "../src/mac-app.ts";

const APP = `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require("node:fs");
const { SEND_WORK_TEST } = process.env;
let said = 0;
const say = () => {
	const lines = readFileSync(SEND_WORK_TEST + "/says", "utf8").split("\\n").slice(0, -1);
	for (const line of lines.slice(said)) console.log(line);
	said = lines.length;
};
say();
setInterval(say, 20);
process.stdin.on("data", (chunk) => appendFileSync(SEND_WORK_TEST + "/told", chunk));
process.stdin.on("end", () => process.exit(0));
`;

const COMMANDS = {
	swiftc: `#!/bin/sh\nfor last; do :; done\ncp "$SEND_WORK_TEST/app" "$last"\n`,
	codesign: "#!/bin/sh\n",
	open: `#!/bin/sh\necho "$*" >> "$SEND_WORK_TEST/open.log"\n`,
};

export interface FakeMac {
	readonly says: (event: MacEvent) => Promise<void>;
	/** Waits until the app was told a `kind` that `fits`; answers the last one. */
	readonly told: <K extends keyof MacTold>(kind: K, fits?: (what: MacTold[K]) => boolean) => Promise<MacTold[K]>;
	readonly opened: () => Promise<string>;
	readonly close: () => Promise<void>;
}

export async function fakeMac(): Promise<FakeMac> {
	const folder = await mkdtemp(join(tmpdir(), "send-work-mac-"));
	const path = process.env["PATH"] ?? "";
	const file = (name: string) => join(folder, name);

	for (const [name, script] of Object.entries({ ...COMMANDS, app: APP })) {
		await writeFile(file(name), script);
		await chmod(file(name), 0o755);
	}

	await writeFile(file("told"), "");
	await writeFile(file("open.log"), "");
	await writeFile(file("says"), `${JSON.stringify({ kind: "ready", languages: ["en-US", "pt-BR"] })}\n`);
	process.env["SEND_WORK_TEST"] = folder;
	process.env["PATH"] = `${folder}${delimiter}${path}`;

	return {
		says: async (event) => appendFile(file("says"), `${JSON.stringify(event)}\n`),
		told: async (kind, fits = () => true) => {
			const ends = performance.now() + 15_000;

			for (;;) {
				const lines = (await readFile(file("told"), "utf8")).split("\n").slice(0, -1);

				const last = lines
					.map((line) => (JSON.parse(line) as Partial<MacTold>)[kind])
					.findLast((what) => what !== undefined && fits(what));

				if (last !== undefined) {
					return last;
				}

				if (performance.now() > ends) {
					throw new Error(`the app wasn't told ${kind}:\n${lines.join("\n")}`);
				}

				await new Promise((done) => setTimeout(done, 30));
			}
		},
		opened: async () => {
			const ends = performance.now() + 15_000;

			for (;;) {
				const log = await readFile(file("open.log"), "utf8");

				if (log !== "" || performance.now() > ends) {
					return log;
				}

				await new Promise((done) => setTimeout(done, 20));
			}
		},
		close: async () => {
			process.env["PATH"] = path;
			delete process.env["SEND_WORK_TEST"];
			await rm(folder, { recursive: true, force: true });
		},
	};
}
