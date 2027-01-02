// Whether a command opened a pull request, and which.

const CREATES = /\bgh\s+pr\s+create\b/;
const ADDRESS = /https:\/\/[^\s"'<>]+\/pull\/\d+/g;

/** `gh pr create` prints the address last, also when there was one for the branch already. */
export function openedBy(args: unknown, output: unknown): string | undefined {
	const { command } = args as { readonly command?: unknown };

	return typeof command === "string" && CREATES.test(command)
		? JSON.stringify(output).match(ADDRESS)?.at(-1)
		: undefined;
}
