// The tools that start a plan from a template. `follow` also runs the template's first steps, those for subagents, so
// that no agent has to write a script for them; from the first step of a person or its own, the plan goes on as any.
import {
	agentTool,
	arr,
	type Context,
	type Ctx,
	described,
	invalid,
	type JsonObject,
	obj,
	opt,
	type PiRoamPrincipal,
	type Static,
	str,
	until,
} from "@earendil-works/pi-roam/v1";
import { chord, type ToolExecutionApi } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	makeAsAgents,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { PlanId, PlanKind, type Template, type TemplateStep, Templates } from "../contract.ts";
import { followUp } from "./asking.ts";
import { found } from "./edits.ts";
import { SHIPPED } from "./shipped.ts";
import { isClosed } from "./steps.ts";
import { subjectOf, Told } from "./told.ts";

const RUN = agentTool(PlanKind.name, "run");
const NAME_MAX = 120;
const SAID_MAX = 6000;

const NAMES: JsonObject = {
	type: "object",
	properties: {
		said: { type: "string", description: "What you found, in a line or two." },
		parts: { type: "array", items: { type: "string", maxLength: NAME_MAX }, maxItems: 500 },
	},
	required: ["said", "parts"],
};

const Came = obj({ step: str(), part: opt(str()), said: str() });
const Failed = obj({ step: str(), part: opt(str()), task: str(), error: str() });

type Came = Static<typeof Came>;

export function templateTools({ here }: SessionObjects): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "templates",
			description:
				"Lists the plan templates: steps to follow again and again, which come with Plan or people saved.",
			parameters: obj({}),
			structuredOutputSchema: obj({
				templates: arr(obj({ title: str(), about: str(), steps: arr(str()) })),
			}),
			replay: "safe",
			execute: async (_args, _api, context) =>
				answered({
					templates: (await chord(async (ctx) => all(ctx), context)).map(({ title, about, steps }) => ({
						title,
						about,
						steps: steps.map((step) => step.title),
					})),
				}),
		}),
		defineTool({
			name: "follow",
			description:
				"Makes a plan from a template and runs its first steps with subagents, up to the first step that is a " +
				"person's or yours. Answers what came out and what to do `next`. It may take long: call it alone.",
			scope: "main",
			replay: "safe",
			parameters: obj({
				template: described(str({ min: 1, max: 200 }), "The template's title."),
				name: described(str({ min: 1, max: 60 }), 'What it is for, in a few words, such as "Pull request 104".'),
				about: described(
					str({ min: 1, max: 2000 }),
					"What to do it for, such as the change or the folder, with all that the subagents need to know. They " +
						"see nothing else of your work.",
				),
			}),
			structuredOutputSchema: obj({
				told: Told,
				plan: PlanId,
				came: arr(Came),
				failed: arr(Failed),
				next: str(),
			}),
			subject: subjectOf,
			execute: async ({ template: wanted, name, about }, api, context) => {
				const made =
					(await api.memo<Made>("made", context)) ??
					(await api.memo<Made>("made", await make(here, wanted, name, api, context), context));

				const { plan, template } = made;
				const { came, failed } = await runFirst(made, about, api, context);
				const { steps } = template;

				return answered({
					told: {
						kind: "made",
						plan,
						steps: steps.length,
						yours: steps.filter(({ yours }) => yours === true).length,
					},
					plan,
					came,
					failed,
					next:
						failed.length > 0
							? `Tell the people what failed. To try again, give each \`failed\` one its task once more with ${RUN}.`
							: "Tell the people what came out, in the chat. When the next step is a person's, end your turn: their " +
								"answer comes as a message. Mark their step done with it if it is still open, then do the other steps " +
								"yourself, each as its detail says, and mark each done when it is, the last one too.",
				});
			},
		}),
	];
}

type Made = Readonly<{ plan: PlanId; template: Template }>;

async function all(ctx: Ctx<PiRoamPrincipal>): Promise<Template[]> {
	const { kept } = await ctx.get(Templates, {});

	return [
		...SHIPPED.map(({ template }) => template),
		...(await until(kept, () => true, ctx)).map(({ template }) => template),
	];
}

async function make(
	here: SessionObjects["here"],
	wanted: string,
	name: string,
	api: ToolExecutionApi,
	context: Context,
): Promise<Made> {
	const { made, steps } = await chord(async (ctx) => {
		const templates = await all(ctx);
		const template = templates.findLast(({ title }) => title.toLowerCase() === wanted.trim().toLowerCase());

		if (template === undefined) {
			throw invalid(
				"args",
				`There is no template "${wanted}". There are: ${templates.map(({ title }) => title).join(", ")}.`,
			);
		}

		const input = { steps: template.steps.map(({ agents: _agents, ...step }) => step) };
		const title = `${template.title}: ${name}`.slice(0, NAME_MAX);
		const plan = await makeAsAgents(here, undefined, PlanKind, { name: title, input }, ctx);
		const ref = await getThingWith(PlanKind, plan, "edit", ctx);

		return { made: { plan, template }, steps: [...ref.steps.value] };
	}, context);

	await followUp(made.plan, { steps, withdraw: [] }, api, context);

	return made;
}

interface Ran {
	readonly came: Came[];
	readonly failed: Static<typeof Failed>[];
}

/** Runs the steps for subagents, in their order, up to the first that is someone else's or fails. */
async function runFirst(
	{ plan, template }: Made,
	about: string,
	api: ToolExecutionApi,
	context: Context,
): Promise<Ran> {
	const came: Came[] = [];
	const names = new Map<string, readonly string[]>();
	const isSource = ({ id }: TemplateStep) => template.steps.some(({ agents }) => agents?.from === id);

	for (const step of template.steps) {
		if (step.agents === undefined || step.yours === true) {
			break;
		}

		if (await isOver(plan, step.id, context)) {
			continue;
		}

		const results = await Promise.all(
			sharesOf(step, names).map(async ({ part, task }, index) => {
				const whole = taskOf(about, task, came);

				const args = {
					plan,
					step: step.id,
					task: whole,
					...(part === undefined ? {} : { part }),
					...(isSource(step) ? { schema: NAMES } : {}),
				};

				const key = `${step.id}-${String(index)}`;
				const { isError, structuredOutput, diagnostics } = await api.executeTool(RUN, args, context, { key });
				context.abortSignal?.throwIfAborted();
				const said = (structuredOutput ?? {}) as { text?: string; result?: Named; error?: string };
				const error = isError ? diagnostics.map(({ message }) => message).join("\n") : said.error;

				return { step: step.id, ...(part === undefined ? {} : { part }), task: whole, said, error };
			}),
		);

		const failed = results.flatMap(({ said: _said, error, ...share }) =>
			error === undefined ? [] : [{ ...share, error }],
		);

		came.push(
			...results
				.filter(({ error }) => error === undefined)
				.map(({ said, task: _task, error: _error, ...share }) => ({
					...share,
					said: (said.result?.said ?? said.text ?? "").slice(0, SAID_MAX),
				})),
		);

		if (failed.length > 0 && !(await isOver(plan, step.id, context))) {
			return { came, failed };
		}

		names.set(step.id, results[0]?.said.result?.parts ?? []);
	}

	return { came, failed: [] };
}

interface Named {
	readonly said: string;
	readonly parts: readonly string[];
}

interface Share {
	readonly part?: string;
	readonly task: string;
}

function sharesOf({ agents, title }: TemplateStep, names: ReadonlyMap<string, readonly string[]>): readonly Share[] {
	if (agents?.parts !== undefined) {
		return agents.parts.map(({ name, task }) => ({ part: name, task }));
	}

	if (agents?.from === undefined) {
		return [{ task: title }];
	}

	const parts = [...new Set(names.get(agents.from))].filter((name) => name !== "");

	return parts.length === 0
		? [{ task: "The step before named nothing to work on. Say so in one line, and change nothing." }]
		: parts.map((part) => ({ part, task: `Your part: ${part}` }));
}

function taskOf(about: string, task: string, came: readonly Came[]): string {
	const before = came.map(({ step, part, said }) => `[${part === undefined ? step : `${step}, ${part}`}] ${said}`);

	return [`This is about: ${about}`, task, ...(before.length === 0 ? [] : ["What came out before:", ...before])].join(
		"\n\n",
	);
}

async function isOver(plan: PlanId, step: string, context: Context): Promise<boolean> {
	return chord(
		async (ctx) => isClosed(found((await getThingWith(PlanKind, plan, "read", ctx)).steps.value, step)),
		context,
	);
}
