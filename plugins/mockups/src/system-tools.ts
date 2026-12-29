// The agents' tools on design systems: make one, change it, and read it part by part.
import {
	bool,
	type Ctx,
	described,
	invalid,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { Starter, type System, SystemChange, SystemId, SystemKind, Title } from "../contract.ts";
import { type Asked, brief } from "./brief.ts";
import { HOW_TO_MAKE } from "./guide.ts";
import { ASKED } from "./look-args.ts";
import { isStarter, STARTERS } from "./starters.ts";
import { systemsIn } from "./styling.ts";

const Which = opt(described(SystemId, "The design system's id. Omit for the session's nearest."));
const Did = obj({ system: SystemId, name: str(), did: str() });

const EMPTY: System = { about: "", scheme: "light", tokens: [], css: "", parts: [], rules: [], screens: [] };

export function systemTools({ here }: SessionObjects): readonly CodeModeTool[] {
	const idOr = async (system: SystemId | undefined, ctx: Ctx<PiRoamPrincipal>): Promise<SystemId> => {
		const id = system ?? (await systemsIn(here.info.value.workspace, ctx)).at(-1)?.id;

		if (id === undefined) {
			throw invalid("args", "This session has no design system yet.");
		}

		return id;
	};

	const startOf = async (from: string | undefined, ctx: Ctx<PiRoamPrincipal>): Promise<System> => {
		if (from === undefined) {
			return EMPTY;
		}

		return isStarter(from)
			? STARTERS[from]
			: (await getThingWith(SystemKind, from as SystemId, "read", ctx)).system.value;
	};

	return [
		defineTool({
			name: "make",
			description:
				"Makes a design system in this session, or in `workspace` if you may make things there. " +
				`${WORKSPACE_FROM}. ${MAKER_NOTE}`,
			parameters: obj({
				name: described(Title, 'The product\'s name for it, such as "Trail look".'),
				from: opt(
					described(
						union([Starter, SystemId]),
						"One of the looks that come with Mockups, or a design system's id.",
					),
				),
				workspace: opt(WorkspaceId),
				...SystemChange,
			}),
			structuredOutputSchema: Did,
			execute: async ({ name, from, workspace, ...changes }, _api, context) =>
				answered(
					await chord(async (ctx) => {
						const system = await startOf(from, ctx);
						const id = await makeAsAgents(here, workspace, SystemKind, { name, input: { system } }, ctx);
						await (await getThingWith(SystemKind, id, "edit", ctx)).write(changes, ctx);

						return { system: id, name, did: "made" };
					}, context),
				),
		}),
		defineTool({
			name: "write",
			description:
				"Changes a design system: every mockup that draws with it changes at once. Give only what changes; tokens, " +
				"parts and good screens are matched by name.",
			parameters: obj({ system: Which, ...SystemChange }),
			structuredOutputSchema: Did,
			execute: async ({ system, ...changes }, _api, context) =>
				answered(
					await chord(async (ctx) => {
						const id = await idOr(system, ctx);
						const ref = await getThingWith(SystemKind, id, "edit", ctx);
						await ref.write(changes, ctx);

						return { system: id, name: ref.name.value, did: "changed" };
					}, context),
				),
		}),
		defineTool({
			name: "read",
			description: "A design system in words. With `parts`, `screen` or `css`, that whole.",
			parameters: obj({
				system: Which,
				how: opt(described(bool(), "How to make a good one, instead.")),
				...ASKED,
			}),
			structuredOutputSchema: str(),
			execute: async ({ system, how, ...asked }, _api, context) =>
				how === true
					? answered(HOW_TO_MAKE)
					: answered(
							await chord(async (ctx) => {
								const id = await idOr(system, ctx);
								const ref = await getThingWith(SystemKind, id, "read", ctx);

								return brief(ref.system.value, ref.name.value, [], asked satisfies Asked);
							}, context),
						),
		}),
	];
}
