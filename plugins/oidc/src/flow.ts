import type { PersonId } from "@earendil-works/pi-roam/v1";
import * as client from "openid-client";
import type { Provider } from "./file.ts";

const PENDING_MS = 10 * 60_000;
/** Anyone may start a sign-in, so what they leave open is bounded. */
const PENDING_MAX = 1000;

/** Who a provider says someone is. */
export interface Identity {
	readonly subject: string;
	readonly name: string;
	/** `undefined`: the provider sent none at all, not even an empty list. */
	readonly groups: readonly string[] | undefined;
	/** The signed-in person who adds this account as theirs. */
	readonly linkTo: PersonId | undefined;
}

interface Pending {
	readonly verifier: string;
	readonly nonce: string;
	readonly way: string;
	readonly until: number;
	readonly linkTo: PersonId | undefined;
}

/** The authorization code flow with PKCE. What a started sign-in needs later is kept here, not in the browser. */
export class Flow {
	readonly #pending = new Map<string, Pending>();
	readonly #configs = new Map<string, Promise<client.Configuration>>();

	/** `again`: the provider asks who it is, also when someone is signed in there. */
	async start(
		provider: Provider,
		redirect: string,
		{ linkTo, again = false }: { readonly linkTo?: PersonId; readonly again?: boolean },
	): Promise<{ readonly url: string; readonly state: string }> {
		const config = await this.#configOf(provider);
		const now = Date.now();

		for (const [state, { until }] of this.#pending) {
			if (until < now || this.#pending.size >= PENDING_MAX) {
				this.#pending.delete(state);
			}
		}

		const [state, nonce, verifier] = [client.randomState(), client.randomNonce(), client.randomPKCECodeVerifier()];

		const url = client.buildAuthorizationUrl(config, {
			redirect_uri: redirect,
			scope: ["openid", "profile", ...provider.scopes].join(" "),
			state,
			nonce,
			code_challenge: await client.calculatePKCECodeChallenge(verifier),
			code_challenge_method: "S256",
			...(again ? { prompt: "login" } : {}),
		});

		this.#pending.set(state, { verifier, nonce, way: provider.way, until: now + PENDING_MS, linkTo });

		return { url: url.href, state };
	}

	async finish(provider: Provider, answer: URL): Promise<Identity> {
		const state = answer.searchParams.get("state") ?? "";
		const pending = this.#pending.get(state);
		this.#pending.delete(state);

		if (pending?.way !== provider.way || pending.until < Date.now()) {
			throw new Error("this sign-in wasn't started here, or was used already");
		}

		const config = await this.#configOf(provider);

		const tokens = await client.authorizationCodeGrant(config, answer, {
			expectedState: state,
			expectedNonce: pending.nonce,
			pkceCodeVerifier: pending.verifier,
			idTokenExpected: true,
		});

		const claims = tokens.claims();

		if (claims === undefined) {
			throw new Error("the provider sent no ID token");
		}

		// By default some providers put only the subject in the ID token.
		const more =
			claims[provider.groupsClaim] === undefined && config.serverMetadata().userinfo_endpoint !== undefined
				? await client.fetchUserInfo(config, tokens.access_token, claims.sub)
				: {};

		const all: Readonly<Record<string, unknown>> = { ...more, ...claims };
		const groups = all[provider.groupsClaim];
		const names = [all["name"], all["preferred_username"], claims.sub];

		return {
			subject: `${claims.iss} ${claims.sub}`,
			name: (names.find((name) => typeof name === "string" && name.trim() !== "") as string).slice(0, 200),
			groups: groups === undefined || groups === null ? undefined : [groups].flat().map(String),
			linkTo: pending.linkTo,
		};
	}

	/** Reads the provider's published setup anew; rejects when it doesn't answer. */
	async ask(provider: Provider): Promise<void> {
		const found = discover(provider);
		await found;
		this.#configs.set(keyOf(provider), found);
	}

	async #configOf(provider: Provider): Promise<client.Configuration> {
		const key = keyOf(provider);
		const config = this.#configs.get(key) ?? discover(provider);
		this.#configs.set(key, config);
		config.catch(() => this.#configs.delete(key));

		return config;
	}
}

const keyOf = ({ issuer, clientId, secret }: Provider): string => JSON.stringify([issuer, clientId, secret]);

async function discover({ issuer, clientId, secret }: Provider): Promise<client.Configuration> {
	const url = new URL(issuer);
	const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";

	return client.discovery(url, clientId, undefined, secret === undefined ? client.None() : secretAuth(secret), {
		execute: [
			client.enableNonRepudiationChecks,
			// eslint-disable-next-line @typescript-eslint/no-deprecated -- a provider on this machine, for tests, has no HTTPS
			...(loopback ? [client.allowInsecureRequests] : []),
		],
		timeout: 10,
	});
}

/** The secret as the provider takes it: in the header unless it says otherwise, which is the standard's default. */
function secretAuth(secret: string): client.ClientAuth {
	const [post, basic] = [client.ClientSecretPost(secret), client.ClientSecretBasic(secret)];

	return (server, ...rest) => {
		const methods = server.token_endpoint_auth_methods_supported ?? ["client_secret_basic"];
		(methods.includes("client_secret_basic") ? basic : post)(server, ...rest);
	};
}
