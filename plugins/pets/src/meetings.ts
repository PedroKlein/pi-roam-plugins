// Whose pets are in a session: the pages that hold its `Meeting` now. Nothing is stored.
import { allow, constant, deny, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { callerKey, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { Meeting, type Visitor } from "../contract.ts";

export function serveMeetings(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Meeting,
		({ session }, _principal, { person: own }, self) => ({
			visitors: self.derive([host.references(Meeting)], ([holders]) => {
				const visitors = new Map<string, Visitor>();

				for (const { params, principal } of holders) {
					if (principal?.kind === "person" && params.session === session && principal.person !== own) {
						visitors.set(principal.person, { person: principal.person, name: principal.name, pet: params.pet });
					}
				}

				return [...visitors.values()].sort((a, b) => a.person.localeCompare(b.person));
			}),
		}),
		{
			admit: ({ session }, principal, self) => {
				if (principal.kind !== "person") {
					return constant(deny("People's pets meet."));
				}

				const { answer } = self.get(SessionAccess, { session, callerKey: callerKey(principal) });

				return self.derive([answer], ([given]) =>
					given === null ? deny("You aren't in this session.") : allow({ person: principal.person }),
				);
			},
		},
	);
}
