// What other plugins' server code adds to every session's sandbox.
import { type Ctx, method, obj, type PiRoamPrincipal, SessionId } from "@earendil-works/pi-roam/v1";
import { sandboxesPlugin } from "./plugin.ts";

/** A session's running container, as a part of another plugin sees it. */
export interface SessionContainer {
	readonly session: SessionId;
	/** Made just now: nobody works in it yet. The session's files can be there from an earlier one. */
	readonly isNew: boolean;
	/**
	 * Runs a shell script in the folder of the session's code, as root, and answers its trimmed output. It rejects with
	 * what the script said when it fails, or takes over `seconds`, 30 unless said.
	 */
	readonly shell: (
		script: string,
		args?: readonly string[],
		options?: { readonly input?: string; readonly seconds?: number },
	) => Promise<string>;
}

export interface ContainerPart {
	/** Shown to the people in the session. */
	readonly name: string;
	/** Set for everything in the container. Not for secrets: `docker inspect` shows them. */
	readonly variables: Readonly<Record<string, string>>;
	/**
	 * Called in each new container before its start script and the agent, then every minute while it runs. When it fails
	 * in a new one, the sandbox doesn't start; later, the session goes on and the Sandbox tab says so.
	 */
	readonly update: (container: SessionContainer, ctx: Ctx<PiRoamPrincipal>) => Promise<void>;
}

export const ContainerParts = sandboxesPlugin.registry<ContainerPart, readonly ContainerPart[]>("container-parts", {
	version: 1,
});

/** For plugins with a part: it checks no caller. */
export const SessionContainers = sandboxesPlugin.local("session-containers", {
	version: 1,
	params: {},
	members: {
		/** Calls every `update` now instead of within a minute, if the session's sandbox runs. */
		update: method(obj({ session: SessionId })),
	},
});
