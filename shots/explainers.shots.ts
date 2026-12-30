import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { MORE, NOTES, PARTS, SAVES } from "../plugins/explainers/test/kept-work.ts";
import { pointAt } from "../plugins/explainers/test/point-at.ts";
import { folderNamed, homeWith, script, stage } from "./stage.ts";

const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const COLUMN = `${LARGE} [data-column]`;
const DRAWN = "iframe[data-drawn=true]";
const NAME = "How Pi keeps your work";
const ASKED = "Explain to me how Pi keeps my work when it stops in the middle of something. Build it visually.";

const SAID =
	"Two parts. I ran a small agent and recorded each save for the first one. The second I only read in tasks.md.";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__explainers__explainer__${verb}(${JSON.stringify(args)});`;

const EXPLAINED = [
	script(call("make", { title: NAME, values: [{ name: "main", value: "#1240e0" }] }), call("look", {})),
	script(
		call("record", { recording: "saves", file: "saves.json", how: "node record.mjs > saves.json", of: [] }),
		...PARTS.map((part) => call("part", part)),
	),
	script(call("show", {})),
	SAID,
	script(
		`const [, id] = /Comment (\\S+) on Save 5/.exec(await tools.pedroklein__explainers__explainer__read({}));`,
		`await tools.pedroklein__explainers__explainer__part({ ...${JSON.stringify(MORE)}, answers: id });`,
	),
	"It is below the picture.",
];

it("an explainer in the large view, a question on a part, its answer, where it comes from, and the tab", async (t) => {
	const folder = await folderNamed(t, "kept-work");
	await writeFile(join(folder, "saves.json"), JSON.stringify(SAVES));
	await writeFile(join(folder, "tasks.md"), NOTES);
	const at = await stage(t, "explainers", { viewport: VIEW });
	const { browser, choose, press, say, shot, type } = at;
	const home = await homeWith(at, "Kept work", EXPLAINED, folder);
	await home.open(await home.session("Pi's saves"));
	await say(ASKED, SAID);
	await browser.wait(`document.querySelectorAll("${COLUMN} ${DRAWN}").length === 2`);
	await shot("large");

	await press('[data-sources="saves"] > button');
	await shot("sources");
	await press('[data-sources="saves"] > button');
	await pointAt(browser, "saves", "Save 5");
	await choose("Ask about Save 5");
	await type("[data-aside] textarea", "What exactly is written here?");
	await shot("ask");
	await choose("Explain this");
	await browser.wait(`document.querySelector('[data-piece="saves"] [data-piece="save-5"] ${DRAWN}')`);
	await shot("grown");

	await choose("Make small");
	await browser.wait(`document.querySelectorAll("[data-column] ${DRAWN}").length === 3`);
	await shot("tab");
});
