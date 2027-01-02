// How each plugin stands on this Pi, as the page says it: also whether one that is on still waits to be set up.
import { PI_WORKSPACE, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ProviderRows } from "@earendil-works/pi-roam/v1/providers";
import { useAction, useHeld, useHost, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useEffect, useState } from "react";
import { Shelf } from "../contract.ts";
import { GATEWAY, GUARD, NEEDS, type Need, PLUGINS, type PluginId, SANDBOX, WEB } from "./catalog.ts";
import { type Checks, useChecks } from "./checks.ts";

const PLUGINS_READ = ["plugins"] as const;
const INFO = ["info"] as const;

export type Standing = "on" | "off" | "missing" | "needsKey" | "notSetUp" | "needsDocker" | "needsMac" | "needsProgram";

const LACKS: Readonly<Partial<Record<Need, Standing>>> = { docker: "needsDocker", mac: "needsMac" };

export interface Standings {
	/** Pi itself, by its id. */
	readonly pi: WorkspaceId;
	readonly of: (id: PluginId) => Standing;
	readonly added: number;
	readonly unset: readonly PluginId[];
	readonly absent: readonly PluginId[];
	/** The first thing `id` needs that isn't on this device; also `undefined` until it is known. */
	readonly lackOf: (id: PluginId) => Need | undefined;
	/** What was looked up on this device. Nothing for somebody who isn't an owner. */
	readonly checks: Checks;
	/** The first thing of each for the whole Pi. */
	readonly gateway: ThingId | undefined;
	readonly web: ThingId | undefined;
	readonly guard: ThingId | undefined;
	readonly sandbox: ThingId | undefined;
	/** The model providers a person is signed in to, the gateway left out. */
	readonly providers: readonly ProviderRows[];
}

const isUnset = (standing: Standing): boolean => !["on", "off", "missing"].includes(standing);

/** `undefined` while it loads. */
export function useStandings(): Standings | undefined {
	const shelf = useHeld(Shelf, {}, PLUGINS_READ);
	const gateway = useFirst(GATEWAY);
	const web = useFirst(WEB);
	const guard = useFirst(GUARD);
	const sandbox = useFirst(SANDBOX);
	const whole = useWorkspace(PI_WORKSPACE, INFO);
	const pi = whole.kind === "ready" ? whole.held.data.info.workspace : undefined;
	const offered = useSessionModels(pi, "new");

	const cannotSearch = useCannotSearch(web);
	const held = shelf.kind === "ready" ? shelf.held.data.plugins : [];
	const checks = useChecks(held.flatMap(({ id, state }) => (state === "on" ? (NEEDS[id] ?? []) : [])));

	if (
		pi === undefined ||
		shelf.kind !== "ready" ||
		gateway === "loading" ||
		web === "loading" ||
		guard === "loading" ||
		sandbox === "loading"
	) {
		return undefined;
	}

	const rows = offered.kind === "ready" ? offered.rows.filter(({ models }) => models.length > 0) : [];
	const runs = (rows as readonly { readonly provider: string }[]).some(({ provider }) => provider === gateway);
	const states = new Map(held.map(({ id, state }) => [id, state]));

	const lackOf = (id: PluginId) => NEEDS[id]?.find((need) => checks.isHere(need) === false);

	const of = (id: PluginId): Standing => {
		const state = states.get(id) ?? "missing";

		if (state !== "on") {
			return state;
		}

		if (id === "gateway" && !runs && offered.kind !== "loading") {
			return "notSetUp";
		}

		const lack = lackOf(id);

		if (lack !== undefined) {
			return LACKS[lack] ?? "needsProgram";
		}

		return id === "web" && cannotSearch ? "needsKey" : "on";
	};

	const stands = PLUGINS.map((id) => [id, of(id)] as const);

	return {
		pi,
		of,
		lackOf,
		checks,
		added: stands.filter(([, standing]) => standing !== "missing" && standing !== "off").length,
		unset: stands.flatMap(([id, standing]) => (isUnset(standing) ? [id] : [])),
		absent: stands.flatMap(([id, standing]) => (standing === "missing" || standing === "off" ? [id] : [])),
		gateway,
		web,
		guard,
		sandbox,
		providers: rows.filter(({ provider }) => (provider as string) !== gateway),
	};
}

/** `false` until it is known. */
function useCannotSearch(web: ThingId | undefined | "loading"): boolean {
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction();
	const [cannot, setCannot] = useState(false);

	useEffect(() => {
		if (web === undefined || web === "loading") {
			return;
		}

		void overlap(async (context) =>
			host.root(async (ctx) => (await ctx.get(Shelf, {})).canSearch({}, ctx), context),
		).then((answer) => {
			setCannot(answer.kind === "done" && !answer.value);
		});
	}, [host, overlap, web]);

	return cannot;
}

function useFirst(name: typeof GATEWAY): ThingId | undefined | "loading" {
	const list = useThings(PI_WORKSPACE, { kind: { kind: "thing", name } });

	if (list.kind === "loading") {
		return "loading";
	}

	return list.kind === "ready" ? list.rows[0]?.thing : undefined;
}
