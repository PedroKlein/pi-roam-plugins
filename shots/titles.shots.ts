import { it } from "node:test";
import { homeWith, stage } from "./stage.ts";

const TITLE = "Fix double charge at checkout";

const ANSWER =
	"The pay button sends two requests, and the payment client retries both. I would add one key per checkout.";

// The test model can't tell the title's request from the agent's, so the session starts with its title.
it("a written title in the sidebar and above the chat", async (t) => {
	const at = await stage(t, "titles");
	const { session, open } = await homeWith(at, "Storefront", [ANSWER]);
	await session("Speed up product search");
	await session("Move images to the CDN");
	await open(await session(TITLE));

	await at.say(
		"hey, can you look at why the checkout page charges people twice when they press pay two times?",
		ANSWER,
	);

	await at.reads(TITLE, "[data-title-bar-title]");
	await at.shot("title");
});
