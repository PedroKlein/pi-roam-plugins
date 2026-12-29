// The agent's own look at a page: agent-browser, run where the session works, in a browser of this plugin's own.
import { type Context, PluginError } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { mockupsPlugin } from "../plugin.ts";
import { type ReadPage, readPage } from "./read-page.ts";

export interface Size {
	readonly width: number;
	readonly height: number;
}

export interface Seen {
	/** A PNG, as Base64. */
	readonly picture: string;
	readonly page: ReadPage;
}

/** What to look at: a page written here, one at an address, or the one another agent's browser is at. */
export type Sight =
	| { readonly kind: "document"; readonly html: string }
	| { readonly kind: "url"; readonly url: string }
	| { readonly kind: "browser"; readonly name: string };

/** Looks under way, by browser: each waits for the one before it. */
const looking = new Map<string, Promise<unknown>>();

export class Eyes {
	readonly #env: ExecutionEnv;
	readonly #name: string;
	readonly #context: Context;

	constructor(env: ExecutionEnv | undefined, name: string, context: Context) {
		if (env === undefined) {
			throw failure("no-machine", "This session works on no machine, so there is no browser to look with.");
		}

		this.#env = env;
		this.#name = name;
		this.#context = context;
	}

	/** Looks at `sight` at `size`: its picture, its parts, and the colours of its variables `names`. */
	async look(sight: Sight, size: Size, names: readonly string[]): Promise<Seen> {
		const before = looking.get(this.#name) ?? Promise.resolve();
		const seen = before.then(async () => this.#look(sight, size, names));

		const done = seen
			.catch(() => undefined)
			.finally(() => {
				if (looking.get(this.#name) === done) {
					looking.delete(this.#name);
				}
			});

		looking.set(this.#name, done);

		return seen;
	}

	async #look(sight: Sight, { width, height }: Size, names: readonly string[]): Promise<Seen> {
		const folder = ok(await this.#env.createTempDir("mockup-", this.#context));
		const at = async (name: string): Promise<string> => ok(await this.#env.joinPath([folder, name], this.#context));
		const browser = sight.kind === "browser" ? sight.name : this.#name;

		try {
			// Set before the page opens: scripts that measure it draw for the right size.
			await this.#run(browser, ["set", "viewport", String(width), String(height)]);

			if (sight.kind === "document") {
				const page = await at("screen.html");
				ok(await this.#env.writeFile(page, sight.html, this.#context));
				await this.#run(browser, ["open", new URL(`file://${page}`).href]);
			} else if (sight.kind === "url") {
				await this.#run(browser, ["open", "--", sight.url]);
			}

			const read = await this.#run(browser, ["eval", `(${readPage.toString()})(${JSON.stringify(names)})`]);
			const picture = await at("screen.png");
			await this.#run(browser, ["screenshot", picture]);
			const file = ok(await this.#env.readBinaryFile(picture, this.#context));

			return { picture: Buffer.from(file).toString("base64"), page: read["result"] as ReadPage };
		} finally {
			await this.#env.remove(folder, { recursive: true, force: true }, this.#context);
		}
	}

	async #run(browser: string, args: readonly string[]): Promise<Readonly<Record<string, unknown>>> {
		let out = "";
		const own = browser === this.#name ? ["--idle-timeout", "3m"] : [];

		const ran = await this.#env.exec(
			["agent-browser", "--session", browser, ...own, "--json", ...args],
			{
				onOutput: (text, _context, { stream }) => {
					out += stream === "stdout" ? text : "";
				},
			},
			this.#context,
		);

		if (!ran.ok) {
			throw failure(
				"no-browser",
				"agent-browser isn't here, so you can't look yourself. A person installs it with: npm i -g agent-browser",
			);
		}

		const answer = parsed(out);

		if (answer?.success !== true) {
			throw failure("browser", `The browser couldn't ${args[0] ?? ""}: ${answer?.error ?? "it gave no answer"}`);
		}

		return answer.data ?? {};
	}
}

function parsed(
	text: string,
): { readonly success?: boolean; readonly error?: string; readonly data?: Record<string, unknown> } | undefined {
	try {
		return JSON.parse(text) as ReturnType<typeof parsed>;
	} catch {
		return undefined;
	}
}

function ok<T>(result: { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error }): T {
	if (!result.ok) {
		throw failure("file", result.error.message);
	}

	return result.value;
}

function failure(code: string, text: string): PluginError {
	return new PluginError(mockupsPlugin.id(code), text);
}
