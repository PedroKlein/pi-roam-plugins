// The way from the page to the model that thinks for the pets: the one of the session on screen, else of the last used.
import { type SelectionRow, sessionOf, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useState } from "react";
import { type Answer, type Banter, Brain, type Heard, type Language, type Met, type Thought } from "../contract.ts";
import type { Pet } from "./pet.ts";
import { trickNames } from "./tricks.ts";

const LOOK_MS = 5000;
/** A model gives up by itself a little earlier. */
const PATIENCE_MS = 25_000;
const STALE_MS = 20 * 60_000;
const DRAWING_MAX = 40_000;
/** An answer from before is no news: a reload asks no model. */
const OPENED_AT = Date.now();

const SPOKEN: Record<Language, string> = {
	pt: "Brazilian Portuguese",
	en: "English",
	es: "Spanish",
	de: "German",
	fr: "French",
};

/** A pet with what it remembers, and how it was set up. */
export interface Someone {
	readonly pet: Pet;
	readonly memory: readonly string[];
	readonly model: ModelChoice | undefined;
	readonly language: Language | undefined;
}

type ToldMet = Omit<Met, "pets"> & { readonly pets: readonly [Someone, Someone] };
type ToldPet = Pick<Heard, "text" | "talk" | "scene" | "others">;

/** Asks a session's model what it makes of what a pet was told. */
export function useHear(): {
	readonly isThinking: boolean;
	/** Stops waiting for the answer. */
	readonly giveUp: () => void;
	/** `undefined` when it couldn't, or not in time. */
	readonly hear: (session: WorkspaceId, someone: Someone, heard: ToldPet) => Promise<Answer | undefined>;
} {
	const host = useHost();
	const thinking = useAction();
	const [asked, setAsked] = useState<symbol>();

	return {
		isThinking: asked !== undefined,
		giveUp: () => {
			setAsked(undefined);
		},
		hear: async (session, someone, heard) => {
			const { pet } = someone;
			const mine = Symbol("asked");
			setAsked(mine);

			const answering = thinking.overlap(async (context) =>
				host.root(async (ctx) => {
					const brain = withTicks(await ctx.get(Brain, { session: sessionOf(session) }), "send");

					return brain?.hear(
						{
							...heard,
							...playedBy(someone),
							pet: selfOf(someone),
							tricks: [...trickNames(pet)],
							...drawingOf(pet),
						},
						ctx,
					);
				}, context),
			);

			const late = new Promise<undefined>((give) => {
				setTimeout(give, PATIENCE_MS);
			});

			const done = await Promise.race([answering, late]);
			setAsked((now) => (now === mine ? undefined : now));

			return done?.kind === "done" ? done.value : undefined;
		},
	};
}

/** Asks a session's model what two pets say to each other; `undefined` when it couldn't. */
export function useBanter(): (session: WorkspaceId, met: ToldMet) => Promise<readonly Banter[] | undefined> {
	const host = useHost();
	const thinking = useAction();

	return async (session, { pets, ...met }) => {
		const done = await thinking.overlap(async (context) =>
			host.root(async (ctx) => {
				const brain = withTicks(await ctx.get(Brain, { session: sessionOf(session) }), "send");

				return brain?.banter({ ...met, ...playedBy(pets[0]), pets: pets.map(selfOf) }, ctx);
			}, context),
		);

		return done.kind === "done" ? done.value : undefined;
	};
}

/** What a pet could say about the session on screen, asked for after something happened there, at most `every` so many ms. */
export function useThoughts(
	someone: Someone,
	shown: SelectionRow | undefined,
	sceneNow: () => string,
	every: number,
): {
	readonly hasThought: boolean;
	readonly takeThought: () => Thought | undefined;
} {
	const host = useHost();
	const thinking = useAction();
	const [thoughts, setThoughts] = useState<readonly Thought[]>([]);
	const session = shown?.row as WorkspaceId | undefined;
	const answeredAt = (shown?.summary as SessionSummary | null | undefined)?.answeredAt ?? 0;

	const muse = useEffectEvent(() => {
		const { at, about } = mused;

		if (Date.now() - at > STALE_MS) {
			setThoughts([]);
		}

		const now = `${session ?? ""} ${String(answeredAt)}`;

		if (
			session === undefined ||
			answeredAt < OPENED_AT ||
			about === now ||
			Date.now() - at < every ||
			!document.hasFocus()
		) {
			return;
		}

		mused = { at: Date.now(), about: now };

		void thinking
			.run(async (context) =>
				host.root(async (ctx) => {
					const brain = withTicks(await ctx.get(Brain, { session: sessionOf(session) }), "send");

					return brain?.muse({ ...playedBy(someone), pet: selfOf(someone), scene: sceneNow() }, ctx);
				}, context),
			)
			.then((done) => {
				if (done.kind === "done" && done.value !== undefined) {
					setThoughts(done.value);
				}
			});
	});

	useEffect(() => {
		const timer = setInterval(muse, LOOK_MS);

		return () => {
			clearInterval(timer);
		};
	}, []);

	const [next] = mused.about.startsWith(`${session ?? ""} `) ? thoughts : [];

	return {
		hasThought: next !== undefined,
		takeThought: () => {
			setThoughts((before) => before.slice(1));

			return next;
		},
	};
}

/** When and about what a model was last asked for thoughts, for all pets of this page. */
let mused = { at: 0, about: "" };

function playedBy({ model }: Someone): Pick<Heard, "model"> {
	return model === undefined ? {} : { model };
}

function selfOf({ pet: { name, about, nature, character, says }, memory, language }: Someone): Heard["pet"] {
	const lines = Object.values(says ?? {})
		.flat()
		.slice(0, 12);

	return {
		name,
		about,
		lines,
		memory: [...memory],
		...(nature === undefined ? {} : { nature }),
		...(character === undefined ? {} : { character }),
		...(language === undefined ? {} : { language: SPOKEN[language] }),
	};
}

function drawingOf(pet: Pet): Pick<Heard, "drawing"> {
	if ("sheet" in pet) {
		return {};
	}

	const { size, colours, parts } = pet;
	const drawing = JSON.stringify({ size, colours, parts });

	return drawing.length > DRAWING_MAX ? {} : { drawing };
}
