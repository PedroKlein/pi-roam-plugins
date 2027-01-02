// What a run comes down to: its tone, and the few lines that say it in a card.
import type { Runs, What } from "../contract.ts";
import type { AgentsResult, Check, Kept, Problem, RoamResult, ShipResult, TryResult, UpdateResult } from "./results.ts";
import type { Words } from "./words.ts";

export type Tone = "good" | "warn" | "bad" | "none";

export interface Line {
	readonly tone: Tone;
	readonly text: string;
}

export interface Standing {
	readonly tone: Tone;
	readonly title: string;
	readonly about: string;
	readonly lines: readonly Line[];
}

const LINES_MAX = 3;

export function standingOf(what: What, runs: Runs, name: string, t: Words): Standing | undefined {
	switch (what) {
		case "try":
			return runs.try && ofTry(runs.try.result, name, t);
		case "update":
			return runs.update && ofUpdate(runs.update.result, name, t);
		case "agents":
			return runs.agents && ofAgents(runs.agents.result, t);
		case "ship":
			return runs.ship && ofShip(runs.ship.result, name, t);
		case "roam":
			return runs.roam && ofRoam(runs.roam.result, t);
	}
}

function ofTry({ shots, problems }: TryResult, name: string, t: Words): Standing {
	const looks = new Set(shots.map(({ look }) => look)).size;

	return {
		tone: problems.length === 0 ? "good" : "bad",
		title: t("triedCard", name),
		about: t("viewsProblems", looks, problems.length),
		lines:
			problems.length === 0
				? [{ tone: "good", text: t("noProblems") }]
				: problems.slice(0, LINES_MAX).map((problem) => ({ tone: "bad", text: lineOf(problem, t) })),
	};
}

function lineOf({ kind, label = "", text }: Problem, t: Words): string {
	switch (kind) {
		case "refused":
			return t("refusedLine", label);
		case "nothing":
			return t("nothingLine", label);
		case "page":
		case "server":
			return firstLine(text);
	}
}

export function titleOf({ kind }: Problem, t: Words): string {
	return t(
		({ refused: "refusedTitle", nothing: "nothingTitle", page: "pageTitle", server: "serverTitle" } as const)[kind],
	);
}

export function aboutOf({ kind, label = "", text }: Problem, t: Words): string {
	switch (kind) {
		case "refused":
			return t("refusedAbout", label, text);
		case "nothing":
			return t("nothingAbout", label);
		case "page":
		case "server":
			return text;
	}
}

export function keptTone({ saved, opened, same = saved }: Kept): Tone {
	if (opened < saved) {
		return "bad";
	}

	return same < saved ? "warn" : "good";
}

export const isBroken = ({ errors, sameVersion, kept }: UpdateResult): boolean =>
	errors.length > 0 || sameVersion.length > 0 || kept.some((each) => keptTone(each) === "bad");

function ofUpdate(result: UpdateResult, name: string, t: Words): Standing {
	const { from, untried, freshErrors } = result;
	const data = savedLine(result, t);
	const fails = freshErrors.length > 0;

	if (untried !== undefined) {
		return {
			tone: "none",
			title: t("untriedTitle"),
			about: t("fromTo", from.version),
			lines: [{ tone: "none", text: firstLine(untried) }],
		};
	}

	return {
		tone: fails ? "bad" : data.tone,
		title: data.tone === "bad" || fails ? t("wouldBreak", name) : t("survives", name),
		about: t("fromTo", from.version),
		lines: [data, { tone: fails ? "bad" : "good", text: t(fails ? "freshFails" : "freshLine") }],
	};
}

function savedLine(result: UpdateResult, t: Words): Line {
	if (isBroken(result)) {
		return { tone: "bad", text: t("savedDont") };
	}

	return result.kept.some((each) => keptTone(each) === "warn")
		? { tone: "warn", text: t("savedOther") }
		: { tone: "good", text: t("savedDo") };
}

export const costOf = ({ answers }: AgentsResult): number => answers.flat().reduce((sum, { cost }) => sum + cost, 0);

/** The short name of a model given as `provider/model`. */
export const modelName = (id: string): string => id.split("/").at(-1) ?? id;

function ofAgents(result: AgentsResult, t: Words): Standing {
	const { answers, asks, models, cut } = result;
	const all = answers.flat();
	const right = all.filter((answer) => answer.right).length;

	const missed = answers.flatMap((row, ask) =>
		row.flatMap((answer, model) =>
			answer.right
				? []
				: [{ tone: "bad" as const, text: t("missedLine", modelName(models[model] ?? ""), asks[ask]?.ask ?? "") }],
		),
	);

	const lines = [...(cut === undefined ? [] : [{ tone: "warn" as const, text: t("cutLine") }]), ...missed];

	return {
		tone: lines.length === 0 ? "good" : "warn",
		title: t("understood", right, all.length),
		about: t("askedOf", asks.length, models.length, costOf(result)),
		lines: lines.slice(0, LINES_MAX),
	};
}

export const isMissing = ({ state }: Check): boolean => state === "missing";

export function checkTitle({ name, state, about }: Check, t: Words): string {
	const isDone = state === "done";
	const [first = ""] = about;

	switch (name) {
		case "update":
			return t(state === "missing" ? "checkUpdateNot" : "checkUpdate");
		case "tests":
			if (isDone) {
				return t("checkTests");
			}

			return t(first === "" ? "checkTestsNone" : "checkTestsNot");
		case "version":
			return isDone ? t("checkVersion", first) : t("checkVersionNot");
		case "types":
			return t(state === "missing" ? "checkTypesNot" : "checkTypes");
		case "check":
			return t(isDone ? "checkCheck" : "checkCheckNot");
		case "phone":
			return t(isDone ? "checkPhone" : "checkPhoneNot");
		case "pictures":
			if (isDone) {
				return t("checkPictures");
			}

			return t(state === "missing" ? "checkPicturesNot" : "checkPicturesNone");
		case "mention":
			return t(isDone ? "checkMention" : "checkMentionNot", first);
	}
}

export function checkAbout({ name, state, about }: Check, t: Words): string {
	if (state === "untried") {
		return about[0] === undefined ? t("notTried") : firstLine(about[0]);
	}

	switch (name) {
		case "update":
			return state === "done" ? t("checkUpdateAbout", about.join(", ")) : firstLine(about[0] ?? "");
		case "tests":
			return state === "done"
				? t("checkTestsAbout", about[0] ?? "0", about[1] ?? "0")
				: about.map(firstLine).join(", ");
		case "version":
			return state === "done" ? t("checkVersionAbout") : t("oldIn", about.join(", "));
		case "pictures":
			return state === "done" ? "" : t("olderThan", about.join(", "));
		case "mention":
			return state === "done" ? "" : t("checkMentionAbout");
		case "types":
		case "check":
		case "phone":
			return firstLine(about[0] ?? "");
	}
}

function ofShip({ to, checks }: ShipResult, name: string, t: Words): Standing {
	const missing = checks.filter(isMissing);

	return {
		tone: missing.length === 0 ? "good" : "warn",
		title: t(missing.length === 0 ? "readyCard" : "almostCard", name, to),
		about: t("doneOf", checks.filter(({ state }) => state === "done").length, checks.length),
		lines:
			missing.length === 0
				? [{ tone: "good", text: t("allDone") }]
				: missing.slice(0, LINES_MAX).map((check) => ({ tone: "warn", text: checkTitle(check, t) })),
	};
}

export function roamAnswer({ plugins }: RoamResult, t: Words): Standing {
	const needs = plugins.filter(({ state }) => state === "needs");
	const works = plugins.filter(({ state }) => state === "works").length;
	const untried = plugins.length - works - needs.length;

	const yes = untried > 0 ? t("yesButUntried", works, plugins.length) : t("yesUpdate", plugins.length);

	return {
		tone: needs.length > 0 || untried > 0 ? "warn" : "good",
		title: needs.length > 0 ? t("notYet", needs.length, plugins.length) : yes,
		about: t("othersWork", works, untried),
		lines: needs
			.slice(0, LINES_MAX)
			.map((plugin) => ({ tone: "bad", text: `${plugin.title}: ${needsWhat(plugin.step, t)}` })),
	};
}

const ofRoam = (result: RoamResult, t: Words): Standing => {
	const { title, ...rest } = roamAnswer(result, t);

	return { ...rest, title: t("canUpdate", result.next), lines: [{ tone: rest.tone, text: title }, ...rest.lines] };
};

export function needsWhat(step: RoamResult["plugins"][number]["step"], t: Words): string {
	switch (step) {
		case "update":
			return t("needsUpdate");
		case "page":
			return t("needsPage");
		case "types":
			return t("needsTypes");
		case "start":
		case undefined:
			return t("needsStart");
	}
}

export const firstLine = (text: string): string => text.trim().split("\n", 1)[0] ?? "";
