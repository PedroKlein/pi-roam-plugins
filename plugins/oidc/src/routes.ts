// The providers as Roam's sign-in takes them: their routes, and what a finished sign-in leads to.
import { type Context, type Ctx, type PersonId, type PiRoamPrincipal, reportError } from "@earendil-works/pi-roam/v1";
import { type HttpRequest, type HttpResponse, People } from "@earendil-works/pi-roam/v1/server";
import { SIGN_IN_PREFIX, SignInFlow, type SignInProvider } from "@earendil-works/pi-roam/v1/server/sign-in";
import { messages } from "../messages.ts";
import type { Provider, Setup } from "./file.ts";
import type { Flow, Identity } from "./flow.ts";
import { Kept } from "./kept.ts";
import { callbackPage, html, startPage, stylesheet } from "./pages.ts";

interface Refusal {
	readonly title?: string;
	readonly problem: string;
	readonly groups?: string[];
}

const refusal = (value: Refusal, status = 403): HttpResponse => ({ kind: "json", status, value: { ...value } });

/** What the routes of a provider work with. */
export interface Desk {
	readonly flow: Flow;
	readonly setup: () => Setup;
	/** Settles what the person may do, before they are let in. */
	readonly signedIn: (person: PersonId, way: string, context: Context) => Promise<void>;
}

/** The pages all providers share. */
export const sharedPages = (setup: () => Setup): SignInProvider => ({
	name: "oidc",
	title: messages.message("title"),
	routes: {
		"GET /": async ({ nonce, origin }) => html(startPage(nonce, new URL(origin).host, setup(), false)),
		"GET /link": async ({ nonce, origin }) => html(startPage(nonce, new URL(origin).host, setup(), true)),
		"GET /page.css": stylesheet,
	},
});

/** A provider's place while the file has no such provider: contributions can't be taken back. */
export const freePlace = (at: number): SignInProvider => ({
	name: `oidc.free-${String(at)}`,
	title: messages.message("title"),
	routes: {},
});

export function providerRoutes(provider: Provider, { flow, setup, signedIn }: Desk): SignInProvider {
	const { way, title } = provider;
	const callback = ({ origin }: HttpRequest): string => `${origin}${SIGN_IN_PREFIX}${way}/callback`;

	return {
		name: way,
		title: messages.message("way", title),
		routes: {
			"GET /callback": async ({ nonce }) => html(callbackPage(nonce, provider, setup())),

			"POST /start": async (request, ctx) => {
				const asked = ((await request.json(1000)) ?? {}) as { readonly link?: unknown; readonly again?: unknown };
				const linkTo = asked.link === true ? await signedInOwner(ctx) : undefined;

				if (asked.link === true && linkTo === undefined) {
					return refusal({ problem: messages("notOwner") });
				}

				try {
					const started = await flow.start(provider, callback(request), { linkTo, again: asked.again === true });

					return { kind: "json", value: started };
				} catch (error) {
					log(provider, "can't be reached", error, ctx);

					return refusal({ problem: messages("unreachable", title) }, 503);
				}
			},

			"POST /finish": async (request, ctx) => {
				const { search } = ((await request.json(20_000)) ?? {}) as { readonly search?: unknown };
				let identity: Identity;

				try {
					identity = await flow.finish(provider, new URL(`${callback(request)}${String(search)}`));
				} catch (error) {
					log(provider, "gave an answer that was refused", error, ctx);

					return refusal({ problem: messages("signInFailed") });
				}

				await (await ctx.get(Kept, {})).see({ way, noGroups: identity.groups === undefined }, ctx);
				const { groups, name } = identity;

				const allowed = provider.groups
					.filter(({ claim }) => groups?.includes(claim) === true)
					.map((group) => group.name);

				if (allowed.length === 0) {
					await forget(way, identity, ctx);
				}

				if (groups === undefined) {
					return refusal({ title: messages("refusedTitle"), problem: messages("noGroups", name, title) });
				}

				if (allowed.length === 0) {
					return refusal({
						title: messages("refusedTitle"),
						problem: messages("refused", name, title, new URL(request.origin).host),
						groups: provider.groups.map((group) => group.name),
					});
				}

				if (identity.linkTo !== undefined) {
					return link(way, identity, ctx);
				}

				const done = await (await ctx.get(SignInFlow, {})).complete(
					{
						provider: way,
						subject: identity.subject,
						name,
						makes: "person",
						groups: allowed,
						label: "",
						kind: "browser",
					},
					ctx,
				);

				if (done.kind !== "signed-in") {
					return refusal({ title: messages("refusedTitle"), problem: messages("removed", name) });
				}

				await signedIn(done.person, way, ctx);

				return { kind: "json", value: { token: done.issued.token } };
			},
		},
	};
}

/** Someone who is in no group anymore loses the groups they had, and is signed out everywhere. */
async function forget(way: string, { subject, name }: Identity, ctx: Ctx): Promise<void> {
	const flow = await ctx.get(SignInFlow, {});

	if ((await flow.personOf({ provider: way, subject }, ctx)) !== null) {
		await flow.complete({ provider: way, subject, name, makes: "none", groups: [], label: "", kind: "browser" }, ctx);

		await flow.revokeIdentity({ provider: way, subject }, ctx);
	}
}

async function link(way: string, { subject, name, linkTo }: Identity, ctx: Ctx): Promise<HttpResponse> {
	const owner = await signedInOwner(ctx);

	if (owner === undefined || owner !== linkTo) {
		return refusal({ problem: messages("notOwner") });
	}

	const flow = await ctx.get(SignInFlow, {});
	const known = await flow.personOf({ provider: way, subject }, ctx);

	if (known !== null && known !== owner) {
		return refusal({ problem: messages("alreadyUsed", name) });
	}

	await flow.identify({ provider: way, subject, person: owner }, ctx);

	return { kind: "json", value: { linked: true } };
}

/** The person who set the server up, when the request is theirs. */
async function signedInOwner(ctx: Ctx): Promise<PersonId | undefined> {
	const { person } = await (await ctx.get(People, {})).owner({}, ctx);
	const me = ctx.principal as PiRoamPrincipal | undefined;

	return me?.kind === "person" && me.person === person ? person : undefined;
}

function log({ key }: Provider, what: string, error: unknown, ctx: Ctx): void {
	reportError(`pedroklein.oidc: ${key} ${what}`, error, ctx);
}
