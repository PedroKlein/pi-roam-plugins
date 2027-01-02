// Where a plugin can put something on Pi Roam's page, with what the page calls each place and the code for it.
// From Pi Roam's docs/ui-extension-points.md.
import type { Part } from "./results.ts";

export const PLACES = [
	{
		id: "Tab",
		slot: "pi.things.hosted-view",
		call: "thingPage",
		code: `thingPage(self, BoardKind, {
  title: messages.message("board"),
  icon: LayersIcon,
  views: [{
    id: BoardView,
    title: messages.message("board"),
    area: "main",
    component: Board,
    read: ["deploys"],
  }],
});`,
	},
	{
		id: "Below",
		slot: "pi.transcript.composer",
		call: "composerPart",
		code: `composerPart(self, {
  slot: "below",
  part: myPlugin.id("line"),
  component: Line,
});`,
	},
	{
		id: "Section",
		slot: "pi.coding.rail-view",
		call: "CodingRailSections",
		code: `self.contribute(CodingRailSections, [{
  slot: "body",
  part: myPlugin.id("recent"),
  title: messages.message("recent"),
  order: 30,
  component: Recent,
}]);`,
	},
	{
		id: "Card",
		slot: "pi.transcript.transcript",
		call: "toolCard",
		code: `toolCard(self, agentTool(BoardKind.name, "start"), {
  describe: () => ({ kind: "tool", verb: messages.message("started") }),
  standalone: true,
  item: StartedCard,
});`,
	},
	{
		id: "Foot",
		slot: "pi.coding.rail-foot-view",
		call: "RailFootView",
		code: `self.contribute(Components, [
  componentOf(RailFootView, MyFoot, { replaces: true }),
]);`,
	},
	{
		id: "Home",
		slot: undefined,
		call: "homePart",
		code: `homePart(self, {
  slot: "tile",
  part: myPlugin.id("tile"),
  component: Tile,
});`,
	},
	{
		id: "Settings",
		slot: undefined,
		call: "PiSettings",
		code: `self.contribute(PiSettings, [{
  slot: "this-pi",
  part: myPlugin.id("settings"),
  order: 20,
  component: SettingsRow,
}]);`,
	},
] as const;

export type PlaceId = (typeof PLACES)[number]["id"];

/** The place a part stands in: of the page's names for it, the nearest that is a place. */
export const placeOf = ({ slots }: Part): (typeof PLACES)[number] | undefined =>
	slots.map((slot) => PLACES.find((place) => place.slot === slot)).find((place) => place !== undefined);

export interface Rect {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

/** What `parts` cover together. */
export function around(parts: readonly Part[]): Rect | undefined {
	if (parts.length === 0) {
		return undefined;
	}

	const x = Math.min(...parts.map((part) => part.x));
	const y = Math.min(...parts.map((part) => part.y));

	return {
		x,
		y,
		width: Math.max(...parts.map((part) => part.x + part.width)) - x,
		height: Math.max(...parts.map((part) => part.y + part.height)) - y,
	};
}
