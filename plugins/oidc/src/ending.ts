import type { Ctx, PersonId, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { WAY_PREFIX } from "./file.ts";

/** What a sign-in needs to go on. */
export interface Limits {
	/** The providers of the file; `undefined` while it can't be read. */
	readonly ways: readonly string[] | undefined;
	/** How old it may be; `undefined` without a file, when only sign-ins of providers that are gone end. */
	readonly age: number | undefined;
}

/** Ends every sign-in past the limits, so nobody stays in without a provider's word. Answers who is still signed in. */
export async function endOld({ ways, age }: Limits, ctx: Ctx<PiRoamPrincipal>): Promise<ReadonlySet<PersonId>> {
	const signIns = await ctx.get(SignIns, {});
	const stay = new Set<PersonId>();
	let after: string | undefined;

	const isAllowed = (way: string): boolean =>
		ways === undefined || ways.includes(way) || (age === undefined ? !way.startsWith(WAY_PREFIX) : way === "owner");

	do {
		const page = await signIns.rows.all.page({}, 100, ctx, after === undefined ? {} : { after });

		for (const { signIn, principal, createdAt, provider } of page.items) {
			if (principal.kind !== "person") {
				continue;
			}

			if (isAllowed(provider) && (age === undefined || createdAt + age > Date.now())) {
				stay.add(principal.person);
			} else {
				await signIns.revoke({ person: principal.person, signIn }, ctx);
			}
		}

		after = page.next;
	} while (after !== undefined);

	return stay;
}
