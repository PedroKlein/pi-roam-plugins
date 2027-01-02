// The Mac this Pi runs on: its box over any app is the owner's desk again, and its microphone writes for their pages.
import { execFile } from "node:child_process";
import {
	checkValue,
	contribute,
	epochNow,
	type FacetHost,
	invalid,
	type JsonValue,
	method,
	nul,
	obj,
	type PersonId,
	type PiRoamPrincipal,
	type Preference,
	reportError,
	reportWarning,
	type SessionId,
	str,
	untilAborted,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { admitOwner, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { Desk, Destination, KeptFor, Mac, MacNow, OpensWith, type Option, type Sent, Speaks } from "../contract.ts";
import { sendWorkPlugin } from "../plugin.ts";
import { type MacCommand, type MacEvent, type MacPlace, startMacApp } from "./mac-app.ts";
import { carbonOf } from "./mac-keys.ts";
import { asPerson, type Root, type ServerHost } from "./people.ts";
import { markRead, tellSession } from "./session.ts";
import { repoName } from "./words.ts";

const PI_APP = "com.earendil.pi-roam";
const LOOK_MS = 400;
/** A session that rests this long without an answer won't give one. */
const SILENT_MS = 20_000;
/** Open sessions shown in the box before anything is searched for. */
const RECENT = 3;
const LEVELS = 16;

const STARTING: MacNow = { box: "starting", shortcut: "", languages: [], heard: null, opened: null };

const Id = obj({ id: str() });

/** The one app and what it says, for as long as the plugin is installed. */
const MacApp = sendWorkPlugin.local("mac-app", {
	version: 1,
	params: {},
	members: { now: MacNow, talk: method(Id, str()), hush: method(Id, nul()) },
});

interface Talk {
	readonly done: (text: string) => void;
	readonly failed: (error: Error) => void;
}

export function serveMac(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(MacApp, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const now = self.writable(STARTING);
		const talks = new Map<string, Talk>();
		let tell: (command: MacCommand) => void = () => undefined;

		const set = (next: Partial<MacNow>) => {
			now.set({ ...now.value, ...next });
		};

		const listen = ({ id = "", text, live, level, error }: MacEvent, isOver: boolean) => {
			const talk = talks.get(id);

			if (talk === undefined) {
				return;
			}

			if (!isOver) {
				const { heard } = now.value;
				const last = heard?.id === id ? heard : { id, text: "", live: "", levels: [] };
				const said = text === undefined ? {} : { text, live: live ?? "" };
				const levels = level === undefined ? last.levels : [...last.levels, level].slice(-LEVELS);
				set({ heard: { ...last, ...said, levels } });

				return;
			}

			talks.delete(id);
			set({ heard: null });

			if (error === undefined) {
				talk.done(text ?? "");
			} else {
				talk.failed(invalid("args", error));
			}
		};

		self.onLive(async (ctx) => {
			const { host: server, cacheDir } = runtime.value;

			try {
				const person = await server.root(async (root) => (await root.get(Things, {})).owner({}, root), ctx);

				await asPerson(
					server,
					person,
					async (as) => {
						const box = new OwnersBox(
							{
								person,
								server,
								tell: (command) => {
									tell(command);
								},
								opened: (session) => {
									set({ opened: { session, at: epochNow() } });
								},
							},
							as,
						);

						tell = startMacApp(
							cacheDir,
							(event) => {
								if (event.kind === "ready") {
									set({ box: "ready", languages: event.languages ?? [] });
								} else if (event.kind === "shortcut") {
									set({ shortcut: event.error ?? "" });
								} else if (event.kind === "heard" || event.kind === "ended") {
									listen(event, event.kind === "ended");
								} else if (event.kind === "failed") {
									reportWarning(`send-work: the box: ${event.error ?? "no reason given"}`, ctx);
								} else {
									box.did(event);
								}
							},
							() => {
								set({ box: "unavailable", languages: [], heard: null });

								for (const id of [...talks.keys()]) {
									listen({ kind: "ended", id, error: "The microphone stopped." }, true);
								}
							},
							ctx,
						);

						await box.follow();
						await untilAborted(as);
					},
					ctx,
				);
			} catch (error) {
				if (ctx.abortSignal?.aborted !== true) {
					reportError("send-work: the box over other apps", error, ctx);
				}
			}
		});

		const hush = (id: string) => {
			tell({ hush: id });
		};

		return {
			now: self.derive([now], ([value]) => value),
			talk: async ({ id }, ctx) => {
				if (now.value.languages.length === 0) {
					throw invalid("args", "This Mac can't turn speech into text.");
				}

				const stop = () => {
					hush(id);
				};

				ctx.abortSignal?.addEventListener("abort", stop, { once: true });

				try {
					return await new Promise<string>((done, failed) => {
						talks.set(id, { done, failed });
						tell({ talk: id });
					});
				} finally {
					ctx.abortSignal?.removeEventListener("abort", stop);
				}
			},
			hush: async ({ id }) => {
				hush(id);

				return Promise.resolve(null);
			},
		};
	});

	contribute(host, sendWorkPlugin.id("keep-mac"), (self) => {
		const { now } = self.get(MacApp, {});

		self.onLive(async (ctx) => {
			await now.watch(ctx);
			await untilAborted(ctx);
		});
	});

	host.serve(
		Mac,
		(_params, _principal, _admitted, self) => {
			const { now, talk, hush } = self.get(MacApp, {});

			return { now, talk: async (which, ctx) => talk(which, ctx), hush: async (which, ctx) => hush(which, ctx) };
		},
		{ admit: admitOwner },
	);
}

interface BoxOptions {
	readonly person: PersonId;
	readonly server: ServerHost;
	readonly tell: (command: MacCommand) => void;
	readonly opened: (session: SessionId) => void;
}

/** Does at the owner's desk what they do in the box. */
class OwnersBox {
	readonly #options: BoxOptions;
	readonly #ctx: Root;
	/** What was sent last from the box: the only work it still shows. */
	#shown = "";
	#sent: readonly Sent[] = [];
	#answered: AbortController | undefined;
	#shortcut: OpensWithValue = OpensWith.default;
	#language = "";
	#kept = KeptFor.default;

	constructor(options: BoxOptions, ctx: Root) {
		this.#options = options;
		this.#ctx = ctx;
	}

	async follow(): Promise<void> {
		await this.#followSetting(OpensWith, (value) => {
			this.#shortcut = value;
		});

		await this.#followSetting(Speaks, (value) => {
			this.#language = value;
		});

		await this.#followSetting(KeptFor, (value) => {
			this.#kept = value;
		});

		this.#configure();
		const sent = await (await this.#desk()).sent.watch(this.#ctx);
		this.#sent = sent.value;

		sent.start(async (call) => {
			if (call.kind === "value") {
				this.#sent = call.value;
				this.#show();
			}

			return Promise.resolve();
		});
	}

	did(event: MacEvent): void {
		this.#do(event).catch((error: unknown) => {
			reportError("send-work: work from the box", error, this.#ctx);

			if (event.id !== undefined) {
				this.#tellFailed(event.id, error);
			}
		});
	}

	async #do({ kind, id = "", text = "", to }: MacEvent): Promise<void> {
		const desk = await this.#desk();

		if (kind === "opened") {
			const places = await desk.places({}, this.#ctx);
			this.#options.tell({ places: arranged(places) });
		} else if (kind === "typed") {
			const found = await desk.find({ text }, this.#ctx);
			this.#options.tell({ found: { ...found, text, options: found.options.map((each) => macPlace(each)) } });
		} else if (kind === "send") {
			this.#shown = id;
			this.#answered?.abort();
			await desk.send({ id, text, to: to === undefined ? null : destinationOf(to) }, this.#ctx);
		} else if (kind === "move" && to !== undefined) {
			await desk.move({ id, to: destinationOf(to) }, this.#ctx);
		} else if (kind === "undo") {
			this.#options.tell({ undone: { id, text: await desk.undo({ id }, this.#ctx) } });
		} else {
			await this.#inSession(kind, id, text);
		}
	}

	async #inSession(kind: MacEvent["kind"], id: string, text: string): Promise<void> {
		const session = this.#sent.find((each) => each.id === id)?.session;

		if (session === undefined || session === null) {
			throw invalid("args", "That session is gone.");
		}

		const { person, server } = this.#options;

		if (kind === "more") {
			const at = Date.now();
			await tellSession(person, session, text, uuidv7(), server, this.#ctx);
			await this.#answer(id, session, at);
		} else if (kind === "open") {
			this.#options.opened(session);

			execFile("open", ["-b", PI_APP], (error) => {
				if (error !== null) {
					reportWarning(`send-work: the Pi app didn't open: ${error.message}`, this.#ctx);
				}
			});
		}
	}

	#show(): void {
		const sent = this.#sent.find(({ id }) => id === this.#shown);

		if (sent === undefined) {
			return;
		}

		const { id, state, to, options, fresh, problem, session, at } = sent;

		this.#options.tell({
			sent: {
				...{ id, state, fresh, problem },
				...(to === null ? {} : { place: macPlace(to) }),
				options: options.map((each) => macPlace(each)),
				ends: `Deleted ${dayOf(at + this.#kept)}, unless you keep it`,
			},
		});

		if (state === "sent" && to?.to.kind === "temporary" && session !== null && this.#answered === undefined) {
			this.#answer(id, session, at).catch((error: unknown) => {
				this.#tellFailed(id, error);
			});
		}
	}

	/** Tells the box the first answer given since `since`. */
	async #answer(id: string, session: SessionId, since: number): Promise<void> {
		this.#answered?.abort();
		const mine = new AbortController();
		this.#answered = mine;
		let restsSince = Date.now();

		while (!mine.signal.aborted && this.#ctx.abortSignal?.aborted !== true) {
			const { state, answers } = await this.#options.server.root(
				async (root) => (await root.get(SessionControl, { session })).answer({ entries: 20 }, root),
				this.#ctx,
			);

			const last = answers.at(-1);

			if (state === "working") {
				restsSince = Date.now();
			} else if (last !== undefined && last.at >= since) {
				this.#options.tell({ answer: { id, text: last.text, problem: "" } });
				const { person, server } = this.#options;
				await markRead(person, session, last.at, server, this.#ctx).catch(() => undefined);

				return;
			} else if (Date.now() - restsSince > SILENT_MS) {
				this.#options.tell({ answer: { id, text: "", problem: "There is no answer. Open it in Pi to see why." } });

				return;
			}

			await new Promise((done) => setTimeout(done, LOOK_MS));
		}
	}

	#tellFailed(id: string, error: unknown): void {
		const problem = error instanceof Error ? error.message : String(error);
		this.#options.tell({ sent: { id, state: "failed", options: [], fresh: false, problem, ends: "" } });
	}

	#configure(): void {
		const shortcut = this.#shortcut === null ? undefined : carbonOf(this.#shortcut);
		this.#options.tell({ config: { ...(shortcut === undefined ? {} : { shortcut }), language: this.#language } });
	}

	async #desk() {
		return this.#ctx.get(Desk, {});
	}

	async #followSetting<T extends JsonValue>(preference: Preference<T>, take: (value: T) => void): Promise<void> {
		const { current } = await this.#ctx.get(MyPreferences, { key: preference.name });
		const watch = await current.watch(this.#ctx);
		take(readPreferenceValue(preference, watch.value));

		watch.start(async (call) => {
			if (call.kind === "value") {
				take(readPreferenceValue(preference, call.value));
				this.#configure();
			}

			return Promise.resolve();
		});
	}
}

type OpensWithValue = typeof OpensWith.default;

function destinationOf(key: string): Destination {
	const to: unknown = JSON.parse(key);

	if (checkValue(Destination, to) !== undefined) {
		throw invalid("args", "That is no place.");
	}

	return to as Destination;
}

/** Places first, each with the sessions last used there, then a temporary one. */
function arranged(options: readonly Option[]): readonly MacPlace[] {
	const sessions = options.filter(({ to }) => to.kind === "session");
	const recent = new Set(sessions.slice(0, RECENT));
	const rest = new Set(sessions);
	const places: MacPlace[] = [];

	for (const option of options.filter(({ to }) => to.kind === "place")) {
		const inside = option.path === "" ? option.name : `${option.path} / ${option.name}`;
		places.push(macPlace(option, option.to.kind === "place" && option.to.repo === ""));

		for (const session of rest) {
			if (session.path === inside) {
				rest.delete(session);
				places.push(macPlace(session, recent.has(session)));
			}
		}
	}

	return [
		...places,
		...[...rest].map((session) => macPlace(session, recent.has(session))),
		macPlace({ to: { kind: "temporary" }, name: "Temporary", path: "", reason: { kind: "chosen" } }, true),
	];
}

function macPlace({ to, name, path, reason }: Option, first = true): MacPlace {
	const repo = to.kind === "place" && to.repo !== "" ? repoName(to.repo) : "";

	const means = {
		place: repo === "" ? "New session" : `New session in ${repo}`,
		session: path === "" ? "Goes on in this session" : `Goes on in this session, ${path}`,
		temporary: "Answers here, deleted after a while",
	};

	const why = { named: `You named ${reason.kind === "named" ? reason.name : ""}`, words: "", chosen: "Your choice" };

	return {
		key: JSON.stringify(to),
		kind: to.kind,
		name: to.kind === "temporary" ? "Temporary" : name,
		detail: to.kind === "place" ? repo : path,
		means: means[to.kind],
		why: reason.kind === "words" ? reason.words : why[reason.kind],
		first,
	};
}

function dayOf(at: number): string {
	const time = new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
	const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);

	if (days <= 1) {
		return days < 1 ? `today at ${time}` : `tomorrow at ${time}`;
	}

	return `in ${String(days)} days`;
}
