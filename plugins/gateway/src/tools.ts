// The agents' tools of a gateway: the same changes its Settings part makes.
import {
	agentTool,
	arr,
	bool,
	type Ctx,
	int,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	type Schema,
	type Static,
	union,
	type WithTicks,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { Alias, GatewayId, GatewayKind, Resets, Rest, Setup } from "../contract.ts";

const GATEWAY_FROM = `\`gateway\` from ${agentTool(Workspace.name, "things")}`;

const Shown = obj({ setup: Setup, resting: arr(Rest) });

/** The tools of a gateway. A person makes one; an agent with Admin on it changes it. */
export function gatewayTools(): CodeModeTool[] {
	return [
		defineTool({
			name: "read",
			description:
				`A gateway's configuration (${GATEWAY_FROM}): its \`providers\` in the order they are tried, each alias's ` +
				"model at each, the `pinned` provider, and the providers `resting`, until when and why.",
			parameters: obj({ gateway: GatewayId }),
			structuredOutputSchema: Shown,
			execute: async ({ gateway }, _api, context) =>
				answered(await chord(async (ctx) => shown(gateway, ctx), context)),
		}),
		changing(
			"set-model",
			"Sets the `model` an `alias` runs on at a `provider` (`null`: none there), adding the alias or the provider " +
				"when it is new. Providers and models are the ones the session's models list.",
			obj({ gateway: GatewayId, alias: Alias, provider: ProviderId, model: union([ModelId, nul()]) }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.setModel(args, ctx),
		),
		changing(
			"remove-alias",
			"Removes an `alias`.",
			obj({ gateway: GatewayId, alias: Alias }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.removeAlias(args, ctx),
		),
		changing(
			"set-provider",
			"Changes a `provider`: its `position` in the order (from 0), `reserve` (used only while pinned), and when its " +
				"limits reset (`resets`). A field left out stays.",
			obj({
				gateway: GatewayId,
				provider: ProviderId,
				position: opt(int({ min: 0 })),
				reserve: opt(bool()),
				resets: opt(Resets),
			}),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.setProvider(args, ctx),
		),
		changing(
			"remove-provider",
			"Removes a `provider` and its models from every alias.",
			obj({ gateway: GatewayId, provider: ProviderId }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.removeProvider(args, ctx),
		),
		changing(
			"pin",
			"Tries `provider` before all others, for every session, until pinned to `null`.",
			obj({ gateway: GatewayId, provider: union([ProviderId, nul()]) }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.pin(args, ctx),
		),
		changing(
			"rest",
			"Leaves `provider` alone until its limit would reset, for every session.",
			obj({ gateway: GatewayId, provider: ProviderId }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.rest(args, ctx),
		),
		changing(
			"wake",
			"Ends a `provider`'s rest.",
			obj({ gateway: GatewayId, provider: ProviderId }),
			async (ref, { gateway: _gateway, ...args }, ctx) => ref.wake(args, ctx),
		),
	];
}

type Configured = WithTicks<(typeof GatewayKind)["contract"], ["configure"]>;

/** A tool that changes a gateway as its Settings part does, and answers the gateway after it. */
function changing<A extends { readonly gateway: GatewayId }>(
	name: string,
	description: string,
	parameters: Schema<A>,
	change: (ref: Configured, args: A, ctx: Ctx<PiRoamPrincipal>) => Promise<unknown>,
): CodeModeTool {
	return defineTool({
		name,
		description: `${description} ${GATEWAY_FROM}. Answers the gateway as \`read\` does.`,
		parameters,
		structuredOutputSchema: Shown,
		execute: async (args, _api, context) =>
			answered(
				await chord(async (ctx) => {
					await change(await getThingWith(GatewayKind, args.gateway, "configure", ctx), args, ctx);

					return shown(args.gateway, ctx);
				}, context),
			),
	});
}

async function shown(gateway: GatewayId, ctx: Ctx<PiRoamPrincipal>): Promise<Static<typeof Shown>> {
	const ref = await getThingWith(GatewayKind, gateway, "look", ctx);

	return { setup: ref.setup.value, resting: ref.resting.value };
}
