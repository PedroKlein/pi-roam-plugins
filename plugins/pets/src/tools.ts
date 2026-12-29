// The agents' tools: how a pet is described, and showing one to the person who asked for it.
import {
	agentTool,
	type Ctx,
	described,
	idOf,
	invalid,
	lit,
	obj,
	type PiRoamPrincipal,
	str,
	ThingsList,
	unknown,
	until,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Hatchery } from "../contract.ts";
import { type Drawn, MOODS, problemsOf } from "./pet.ts";
import { previewOf } from "./preview.ts";
import { STARTERS } from "./starters.ts";

const GUIDE_TOOL = agentTool(Hatchery.name, "guide");

export const HATCHERY_DESCRIPTION = "Pets: draws a person's 2D pet, any creature or thing, from a description.";

export const HATCHERY_INSTRUCTIONS =
	`Only when a person asks for a pet or a change to theirs: read ${GUIDE_TOOL} first, draw it, and show it with ` +
	`${agentTool(Hatchery.name, "show")}. They get a card with it, moving, and keep it from there.`;

const FORMAT = `A pet is one JSON object. It is drawn pixel by pixel on a small grid and moves by itself.

{ pet: 1, name, about, nature?, character?, says?, size: [width, height], colours: [{ key, hex }], outline?, gait, plain?, parts: [...] }

- size: 8 to 64 each; around [20, 20] looks best and suits the others. x goes right, y goes down. The pet faces right.
- colours: each has a key of one character and a hex such as "#f4a259". 5 to 9 colours: base, a darker shade for the
  side away from the light, a lighter belly or shine, and one accent.
- outline: the key of the colour of the line drawn around the whole pet. Almost always give a dark one. Leave a pixel
  of room; the line goes outside your pixels.
- gait: walk (feet), hop (no feet or springy), float (ghosts, fish, balloons), slide (wheels, snails), roll (round things).
- parts: drawn in order, so back to front: tail, far limbs, feet, body, belly, face, hat. Each part:
  { name, at: [x, y], then exactly one of rows | frames | oval | box, mirror?, moves?, when?, hidden? }
  - rows: strings, a character per pixel, "." for nothing: ["o....", "oo...", "opo.."].
  - frames: several rows, shown in turn, for fire, wheels, wings or a screen.
  - oval: [width, height] and box: [width, height], filled with colour: "<key>". An oval in a darker colour with a
    slightly smaller or shifted one on top makes a shaded body.
  - mirror: true draws it again on the other side of the grid: eyes, ears, feet, arms.
  - moves: breathe (the default), still, step (feet), wag (tails), flap (wings, fins, gills), sway (leaves, antennas),
    wave (arms; lifted when it asks), bounce (lids, hats), blink (eyes; always give eyes this), twinkle (lights).
  - when: another look in a mood, such as { failed: { rows: [...] }, ask: { hidden: false } }. Moods: ${MOODS.join(", ")}.
- It gets a letter to hold up when it asks, a laptop at work, a paper to read, Zs asleep and a tear after a failure.
  Set plain: true to leave all of these out, and then show those moods with \`when\`.
- says: what it says now and then: { calm: [...], work: [...], ask: [...], done: [...], failed: [...],
  poked: [...], petted: [...] }, each up to 12
  lines of up to 80 characters. Give it a character of its own: short, dry, funny, never about private things.

- nature: { lively, curious, friendly, sleepy }, each 0 to 10: it decides what the pet does with its day.
- character: how it talks and behaves, in a sentence or two, for the model that plays it.
- tricks: leave them out; it learns those from its person. When you change a pet, keep the ones it has.

Be bold: the silhouette alone should say what it is. Exaggerate what is typical (a teapot's spout, an octopus's arms),
make the head big and the eyes 2 to 3 pixels wide and low on the face, and give things a face too. Give it one habit
nobody asked for. Don't draw a character that belongs to somebody: make an original one.

After every show, look at the picture you get back, be critical (is it recognisable, are the eyes on the face, does
anything float loose?), and improve it, usually once or twice. Keep its
name meanwhile: the card then turns to the new look, with the earlier ones behind it. Then say in one line that it is on the card.`;

export function hatcheryTools({ here }: SessionObjects): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "guide",
			description: "How to describe a pet, with examples. Read it before drawing one.",
			parameters: obj({}),
			structuredOutputSchema: obj({ format: str(), examples: str() }),
			replay: "safe",
			execute: async () =>
				Promise.resolve(
					answered({ format: FORMAT, examples: STARTERS.map((pet) => JSON.stringify(pet)).join("\n") }),
				),
		}),
		defineTool({
			name: "show",
			description:
				"Shows the person a pet, moving, to keep. Answers `{ id, image }`: look at it with `image(result.image)`, two " +
				`frames of each mood (${MOODS.join(", ")}), and never print its \`data\`.`,
			parameters: obj({ pet: described(unknown(), "The pet, as the guide says.") }),
			structuredOutputSchema: obj({
				id: str(),
				image: obj({ type: lit("image"), data: str(), mimeType: str() }),
			}),
			subject: (_args, outcome) => {
				const shown = outcome?.structuredOutput as { readonly id: string } | undefined;

				return { id: shown?.id ?? null };
			},
			execute: async ({ pet }, _api, context) => {
				const problems = problemsOf(pet);

				if (problems.length > 0) {
					throw invalid("args", problems.slice(0, 10).join("\n"));
				}

				if ("sheet" in (pet as object)) {
					throw invalid("args", "Describe the pet in parts.");
				}

				const drawn = pet as Drawn;

				const id = await chord(
					async (ctx) => (await hatcheryOf(here.info.value.workspace, ctx)).show({ pet: drawn }, ctx),
					context,
				);

				return answered({ id, image: { type: "image" as const, data: previewOf(drawn), mimeType: "image/png" } });
			},
		}),
	];
}

async function hatcheryOf(workspace: SessionObjects["here"]["info"]["value"]["workspace"], ctx: Ctx<PiRoamPrincipal>) {
	const { list } = await ctx.get(ThingsList, { workspace, kind: Hatchery.name, from: "" });
	const row = (await until(list, () => true, ctx)).rows.at(-1);
	const hatchery = row === undefined ? undefined : idOf(Hatchery, row);

	if (hatchery === undefined) {
		throw invalid("args", "Pets isn't ready yet. Try again in a moment.");
	}

	return getThingWith(Hatchery, hatchery, "draw", ctx);
}
