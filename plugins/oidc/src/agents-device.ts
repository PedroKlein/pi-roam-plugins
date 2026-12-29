// What a page needs to say why a session's agents have no This device, and to warn before that happens.
import {
	type Admission,
	type Admit,
	allow,
	callerKeyOf,
	deny,
	type FacetHost,
	type PersonId,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerOfPrincipal, configFile, givesTo, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAccess } from "@earendil-works/pi-roam/v1/server/environments";
import { AgentsDevice } from "../contract.ts";
import { OidcFile, type Setup, setupOf } from "./file.ts";
import { Kept } from "./kept.ts";

const PRESENT = allow({});
const NOT_PRESENT: Admission<never> = deny("not present there");

const admitPresent: Admit<typeof AgentsDevice, PiRoamPrincipal> = ({ workspace }, principal, self) =>
	self.derive([givesTo(self, workspace, callerOfPrincipal(principal))], ([answers]) =>
		Object.hasOwn(answers, workspace) ? PRESENT : NOT_PRESENT,
	);

export function serveAgentsDevice(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		AgentsDevice,
		({ workspace }, _principal, _admitted, self) => {
			const file = self.follow(configFile(self, OidcFile).attach);
			const kept = self.get(Kept, {});
			const device = self.get(OneThing, { kind: ThisDevice.name }).thing;
			const agents = { kind: "agent", session: workspace as string as SessionId } as const;
			const forAgents = givesTo(self, workspace, agents);
			const lost = self.writable(false);

			self.on(
				self.derive([device, forAgents], ([thing, answers]) => ({
					thing,
					access: machineAccess(agents, answers[thing]),
				})),
				async ({ value: { thing, access } }, ctx) => {
					const things = await ctx.get(Things, {});
					const callerKey = callerKeyOf({ kind: "server" });
					// Where the server gets none either, someone hid it: that has nothing to do with who may write.
					const isThere = (await things.answerOf({ workspace, thing, callerKey }, ctx)) !== null;
					lost.set(isThere && access === "none");
				},
			);

			return {
				device,
				atRisk: self.derive([file, kept.offDevice], ([now, people]) => keepsOffDevice(setupOf(now), people)),
				lost: self.derive([file, lost], ([now, isLost]) => isLost && setupOf(now).file !== "none"),
			};
		},
		{ admit: admitPresent },
	);
}

/** With a file that can't be read, whoever is kept off already tells that the option was on. */
export function keepsOffDevice({ file, onlyOwners }: Setup, offDevice: readonly PersonId[]): boolean {
	return file === "unreadable" ? offDevice.length > 0 : onlyOwners;
}
