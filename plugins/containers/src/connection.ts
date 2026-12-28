// Pi's own program inside a container, reached through a command of this device. The server and a session's worker each
// have their own connection, so this names types only.
import type { Connection } from "@earendil-works/pi-roam/v1/worker";
import type { ContainerId } from "../contract.ts";

/** Where the program is put in a container. */
export const DAEMON = "/tmp/pi-env";

/** What starts it, by the command that runs something inside. */
export const connecting = (inside: readonly string[]): ConstructorParameters<typeof Connection>[0] => ({
	command: [...inside, DAEMON],
});

/** The file namespace of a container, the same on the server and a worker. */
export const filesOf = (container: ContainerId): string => `pedroklein.container:${container}`;
