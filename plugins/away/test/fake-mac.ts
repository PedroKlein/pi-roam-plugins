// A Mac's commands, in a folder first on PATH: `swiftc` leaves a stand-in for the helper, which writes down what it is
// told to show and says what the test has it say; the others write down how they were called.
import { appendFile, chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { Alert } from "../src/helper.ts";

const HELPER = `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require("node:fs");
const { AWAY_TEST } = process.env;
let said = 0;
const say = () => {
	const lines = readFileSync(AWAY_TEST + "/says", "utf8").split("\\n").slice(0, -1);
	for (const line of lines.slice(said)) console.log(line);
	said = lines.length;
};
say();
setInterval(say, 20);
process.stdin.on("data", (chunk) => appendFileSync(AWAY_TEST + "/told", chunk));
process.stdin.on("end", () => process.exit(0));
`;

const COMMANDS = {
	swiftc: `#!/bin/sh\n[ -e "$AWAY_TEST/no-compiler" ] && exit 1\nfor last; do :; done\ncp "$AWAY_TEST/helper" "$last"\n`,
	codesign: "#!/bin/sh\n",
	lsregister: "#!/bin/sh\n",
	caffeinate: `#!/bin/sh\ntrap 'echo stop >> "$AWAY_TEST/caffeinate.log"; exit' TERM\necho "start $*" >> "$AWAY_TEST/caffeinate.log"\nwhile :; do sleep 0.05; done\n`,
	pmset: `#!/bin/sh\ncat "$AWAY_TEST/battery"\n`,
	open: `#!/bin/sh\necho "$*" >> "$AWAY_TEST/open.log"\n`,
};

export interface FakeMac {
	/** The alerts shown so far, and those taken back. */
	readonly shown: () => Promise<readonly Alert[]>;
	readonly removed: () => Promise<readonly string[]>;
	/** Has the helper say `event`. */
	readonly says: (event: object) => Promise<void>;
	/** What `caffeinate` or `open` was called with, a line a call; `caffeinate` adds `stop` when it is ended. */
	readonly calls: (command: "caffeinate" | "open") => Promise<readonly string[]>;
	readonly battery: (state: "AC Power" | "Battery Power", percent: number) => Promise<void>;
	readonly withoutCompiler: () => Promise<void>;
	readonly close: () => Promise<void>;
}

export async function fakeMac(): Promise<FakeMac> {
	const folder = await mkdtemp(join(tmpdir(), "away-mac-"));
	const path = process.env["PATH"] ?? "";
	const file = (name: string) => join(folder, name);

	await writeFile(file("helper"), HELPER);
	await chmod(file("helper"), 0o755);

	for (const [name, script] of Object.entries(COMMANDS)) {
		await writeFile(file(name), script);
		await chmod(file(name), 0o755);
	}

	for (const name of ["told", "caffeinate.log", "open.log"]) {
		await writeFile(file(name), "");
	}

	process.env["AWAY_TEST"] = folder;
	process.env["PATH"] = `${folder}${delimiter}${path}`;

	const linesOf = async (name: string) =>
		(await readFile(file(name), "utf8")).split("\n").filter((line) => line !== "");

	const told = async () =>
		(await linesOf("told")).map((line) => JSON.parse(line) as { show?: Alert; remove?: readonly string[] });

	const battery: FakeMac["battery"] = async (state, percent) =>
		writeFile(
			file("battery"),
			`Now drawing from '${state}'\n -InternalBattery-0 (id=1)\t${String(percent)}%; charged; 0:00 remaining\n`,
		);

	await battery("AC Power", 100);
	await writeFile(file("says"), `${JSON.stringify({ kind: "ready" })}\n`);

	return {
		shown: async () => (await told()).flatMap(({ show }) => (show === undefined ? [] : [show])),
		removed: async () => (await told()).flatMap(({ remove }) => remove ?? []),
		says: async (event) => appendFile(file("says"), `${JSON.stringify(event)}\n`),
		calls: async (command) => linesOf(`${command}.log`),
		battery,
		withoutCompiler: async () => writeFile(file("no-compiler"), ""),
		close: async () => {
			process.env["PATH"] = path;
			delete process.env["AWAY_TEST"];
			await rm(folder, { recursive: true, force: true });
		},
	};
}
