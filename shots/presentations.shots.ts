import { it } from "node:test";
import { participant } from "@earendil-works/pi-roam/v1";
import { LATE_BUS } from "../plugins/presentations/test/late-bus.ts";
import { button, enter, homeWith, PHONE, script, stage } from "./stage.ts";

const VIEW = { width: 1440, height: 900, phone: false };
const LARGE = "[data-large]";
const STAGE = `${LARGE} [data-stage]`;
const DRAWN = "iframe[data-drawn=true]";
const NAME = "The last bus leaves too early";
const ASKED = "Ten minutes for the transport committee on Tuesday: two late buses on route 9, six months on trial.";
const SAID = "Six slides, about ten minutes. The estimate on slide 5 is mine: check it before Tuesday.";

const call = (verb: string, args: object): string =>
	`await tools.pedroklein__presentations__deck__${verb}(${JSON.stringify(args)});`;

const TALK = [
	script(call("make", { title: NAME, minutes: 10, values: [{ name: "main", value: "#1d4f7c" }] }), call("look", {})),
	script(...LATE_BUS.map((slide) => call("slide", slide))),
	script(call("show", {})),
	SAID,
];

it("a deck in the large view, with a comment, its look, the tab and the presenter's page", async (t) => {
	const at = await stage(t, "presentations", { viewport: VIEW });
	const { browser, choose, press, say, shot, size, type } = at;
	const home = await homeWith(at, "Route 9", TALK);
	await home.open(await home.session("Late bus"));
	await say(ASKED, SAID);
	const ben = await enter(at, home, "Ben", participant, VIEW);
	t.after(async () => ben.close());

	const on = async (slide: string) => {
		await press(`${LARGE} [data-small-slide="${slide}"]`);
		await browser.wait(`document.querySelector('${STAGE} [data-slide="${slide}"] ${DRAWN}')`);
	};

	await browser.wait(`document.querySelectorAll("${LARGE} nav ${DRAWN}").length === 6`);
	await on("chart");
	await shot("large");

	const { x, y } = await browser.evaluate<{ readonly x: number; readonly y: number }>(`(() => {
		const { x, y, width, height } = document.querySelector('${STAGE} [data-slide="chart"]').getBoundingClientRect();
		return { x: x + width * 0.25, y: y + height * 0.6 };
	})()`);

	for (const kind of ["mousePressed", "mouseReleased"]) {
		await browser.call("Input.dispatchMouseEvent", { type: kind, x, y, button: "left", clickCount: 1 });
	}

	await type("[data-aside] textarea", "Count people, not boardings. Some board twice.");
	await shot("comment");
	await choose("Add");
	await choose("Make small");
	await browser.wait(`document.querySelector("[data-compact] ${DRAWN}")`);
	await shot("tab");

	await choose("Present");
	await browser.wait(`document.querySelector("[data-presenter=cover] ${DRAWN}")`);
	await ben.wait(button("Watch"));
	await ben.evaluate(`${button("Watch")}.click()`);
	await browser.wait(`document.querySelector("[data-presenter]").innerText.includes("Ben is watching")`);
	await choose("Next slide");
	await browser.wait(`document.querySelector("[data-presenter=claim] ${DRAWN}")`);
	await shot("presenter");
	await size(PHONE);
	await shot("phone");
});
