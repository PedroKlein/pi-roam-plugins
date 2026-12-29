import type { RequestId } from "@earendil-works/pi-roam/v1";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";
import { askPlugin } from "../plugin.ts";

/** What the details show: one option of a form's question, by their places in it, or `all` to compare. */
export interface Spot {
	readonly request: RequestId;
	readonly question: number;
	readonly option: number | "all";
}

/** The details beside the chat. */
export const DetailsPane = plugin(askPlugin.name).sidePart<Spot>("details");

/** The ways to move the details open beside the chat: opening them again without the focus doesn't move them. */
export const movers = new Map<RequestId, (spot: Spot) => void>();

/** The details' piece of the address. */
export const spotRoute: RouteShape<Spot> = {
	parse: ([request, question = "", option = "", ...inner]) => {
		if (request === undefined || !isIndex(question) || !(option === "all" || isIndex(option))) {
			return undefined;
		}

		const at = option === "all" ? option : Number(option);

		return { value: { request: request as RequestId, question: Number(question), option: at }, inner };
	},
	format: ({ request, question, option }) => [request, String(question), String(option)],
};

const isIndex = (text: string): boolean => /^\d{1,2}$/.test(text);
