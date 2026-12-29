import type { RequestId } from "@earendil-works/pi-roam/v1";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";
import { askPlugin } from "../plugin.ts";

/** What the details show of a form's question: the picture or the explanation of one option, by their places in it. */
export interface Spot {
	readonly request: RequestId;
	readonly show: "picture" | "explain";
	readonly question: number;
	/** `all`: the pictures to compare, or the question itself explained. */
	readonly option: number | "all";
}

/** The details beside the chat. */
export const DetailsPane = plugin(askPlugin.name).sidePart<Spot>("details");

/** The ways to move the details open beside the chat: opening them again without the focus doesn't move them. */
export const movers = new Map<RequestId, (spot: Spot) => void>();

/** The details' piece of the address. */
export const spotRoute: RouteShape<Spot> = {
	parse: ([request, show, question = "", option = "", ...inner]) => {
		if (
			request === undefined ||
			!(show === "picture" || show === "explain") ||
			!isIndex(question) ||
			!(option === "all" || isIndex(option))
		) {
			return undefined;
		}

		const at = option === "all" ? option : Number(option);

		return { value: { request: request as RequestId, show, question: Number(question), option: at }, inner };
	},
	format: ({ request, show, question, option }) => [request, show, String(question), String(option)],
};

const isIndex = (text: string): boolean => /^\d{1,2}$/.test(text);
