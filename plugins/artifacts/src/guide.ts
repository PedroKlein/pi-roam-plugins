// What the agent reads before it makes a design system.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { SystemKind } from "../contract.ts";
import { STARTERS } from "./starters.ts";

export const SYSTEM_DESCRIPTION =
	"Design systems: how this product looks and speaks. What you draw follows it, and so should what you build.";

const SYSTEM = (verb: string): string => agentTool(SystemKind.name, verb);

/** `api()` shows these only up to 400 characters. */
export const SYSTEM_INSTRUCTIONS =
	"Follow the session's design system in what you draw and in the code you write: `read` gives it in short, then ask for the " +
	"parts you need. Before you `make` or `write` one, `read({ how: true })` says how.";

/** How to make and keep a design system. */
export const HOW_TO_MAKE = [
	`A design system says how one product looks and speaks. ${SYSTEM("read")} gives the session's in short; ask for the ` +
		"parts you need by name, never for everything. Follow it in what you draw and in the code you write.",
	"To make one from a project that exists, read before you write: its CSS variables or theme file, its component " +
		"library, a `DESIGN.md` if there is one, and two or three finished pages. Take the values as they are, with the " +
		"names the code uses, so that a drawing's `var(--…)` is the one in the build. Write down what the code does, not what " +
		"you would like; ask about contradictions.",
	`For a new product, start \`from\` the look nearest to it (${Object.keys(STARTERS).join(", ")}) and change what makes ` +
		"it this product's: the main colour, the fonts, the corners, the words, the good screens.",
	"What it holds: `about`, how it feels and who uses it. `tokens`, each value with its job in `about`, its `dark` " +
		"version, and `choices` where people may want to try others. `css`, the classes. `parts`, each with its states as " +
		"HTML made of those classes, and when not to use it; also what shows when there is nothing, while it loads and when " +
		"it fails. `rules` for words, always and never. Two or three good `screens`, finished ones: they teach more than any " +
		"rule. Leave out what nobody decided.",
	`Then draw with it: the Design system tab beside what you draw shows it all, and people try its choices there. Those ` +
		"stay on that one.",
	"A project's design system is there for all its sessions, and people decide on it. You mostly can't write it yourself: " +
		`make one in your session with the same name (\`from\` its id), change that, draw with it, and tell the ` +
		"person that the button at the top of its Design system tab puts it in the whole project.",
	'For Pi Roam plugins you need none: screens with `look: "roam"` are drawn with Pi Roam\'s own parts and values.',
].join("\n\n");
