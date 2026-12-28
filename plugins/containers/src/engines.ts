// The commands that make, reach and remove a container, on Docker and on Kubernetes.
import type { Box, Engine } from "../contract.ts";

const IDLE = "trap 'exit 0' TERM; while :; do sleep 3600 & wait $!; done";
const POD = ".status.containerStatuses[0]";
const LABEL = "pi-roam=container";

interface Commands extends Pick<Box, "inside" | "remove"> {
	/** Makes it, and gets its image first. */
	readonly start: readonly string[];
	/** Prints `true` once it runs, else what it waits for. */
	readonly runs: readonly string[];
}

/** The commands of the engine, with `program` as the full path of its command line. */
export function commandsOf(engine: Engine, program: string, image: string, name: string): Commands {
	if (engine.kind === "docker") {
		return {
			start: [
				...[program, "run", "--detach", "--init", "--name", name, "--label", LABEL],
				...["--security-opt", "no-new-privileges", "--entrypoint", "sh", image, "-c", IDLE],
			],
			runs: [program, "inspect", "--format", "{{.State.Running}}", name],
			inside: [program, "exec", "--interactive", name],
			remove: [program, "rm", "--force", "--volumes", name],
		};
	}

	const kubectl = [program, "--context", engine.context, "--namespace", engine.namespace];

	return {
		start: [
			...[...kubectl, "run", name, "--image", image, "--restart", "Never", "--labels", LABEL],
			...["--command", "--", "sh", "-c", IDLE],
		],
		runs: [...kubectl, "get", "pod", name, "--output", `jsonpath={${POD}.ready}{${POD}.state.waiting.reason}`],
		inside: [...kubectl, "exec", "--stdin", name, "--"],
		remove: [...kubectl, "delete", "pod", name, "--ignore-not-found", "--wait=false"],
	};
}

/** The command line of the engine. */
export const programOf = ({ kind }: Engine): string => (kind === "docker" ? "docker" : "kubectl");
