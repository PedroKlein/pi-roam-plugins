// What a kind's own server code does about its artifacts: ends them, and hands over what it kept itself before.
import { allow, constant, deny, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { Keeping } from "../share/contract.ts";
import { StyleStore } from "./style-store.ts";
import { settle } from "./talk.ts";
import { TalkStore } from "./talk-store.ts";

export function serveKeeping(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Keeping,
		({ artifact }, _principal, _admitted, self) => {
			const talk = self.get(TalkStore, {});
			const looks = self.get(StyleStore, {});

			return {
				end: async (_args, ctx) => {
					await looks.drop({ artifact }, ctx);

					return settle(await talk.drop({ artifact }, ctx), ctx);
				},
				adopt: async (args, ctx) => talk.adopt({ artifact, ...args }, ctx),
				adoptLook: async ({ style }, ctx) => looks.restyle({ artifact, style }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("only a kind's own server code does this")),
		},
	);
}
