// Who answered a request, for the worker that raised it: a settled request's result names nobody.
import {
	allow,
	constant,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	SessionRequests,
} from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf } from "@earendil-works/pi-roam/v1/server";
import { type Answerer, type AskAnswer, WhoAnswered } from "../contract.ts";

export function serveWhoAnswered(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		WhoAnswered,
		({ session }) => ({
			who: async ({ request }, ctx): Promise<Answerer[]> => {
				// It refuses a request of another session.
				await (await ctx.get(SessionRequests, { session })).read({ request }, ctx);
				const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

				if (outcome.kind === "resolved") {
					return outcome.answers.map(({ person, name = "", answer }) => ({
						person,
						name,
						answer: answer as AskAnswer | null,
					}));
				}

				return outcome.kind === "declined" ? [{ person: outcome.by, name: outcome.name ?? "", answer: null }] : [];
			},
		}),
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? allow({})
						: deny("only the session that asked learns who answered"),
				),
		},
	);
}
