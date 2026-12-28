// A small OIDC provider on this machine, for tests: discovery, the authorization code flow with PKCE, and userinfo.
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

export interface Account {
	readonly name: string;
	/** `undefined`: the provider sends no groups claim. */
	groups?: readonly string[];
}

export interface FakeProvider {
	readonly issuer: string;
	/** By their user name, which is their subject too. Tests change it as they go. */
	readonly accounts: Map<string, Account>;
	/** What goes wrong with the next ID token. */
	forge?: "nonce" | "audience" | "expired" | "key";
	/** Whether groups are only at userinfo, as some providers do by default. */
	groupsAtUserinfo?: boolean;
	/** The parameters of the last sign-in it was asked for. */
	asked?: URLSearchParams;
	readonly close: () => Promise<void>;
}

const CLIENT = "roam";

export async function fakeProvider(accounts: Record<string, Account>, secret?: string): Promise<FakeProvider> {
	const [{ privateKey, publicKey }, other] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
	const jwk = { ...(await exportJWK(publicKey)), kid: "one", alg: "RS256", use: "sig" };
	const codes = new Map<string, { readonly user: string; readonly asked: URLSearchParams }>();
	const signedIn = new Map<string, string>();

	const server = createServer((request, response) => {
		const url = new URL(request.url ?? "/", issuer);

		const json = (value: unknown, status = 200): void => {
			response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
		};

		const claimsOf = (user: string): Record<string, unknown> => {
			const { name, groups } = provider.accounts.get(user) ?? { name: user };

			return { name, ...(groups === undefined ? {} : { groups }) };
		};

		const answer = async (): Promise<void> => {
			switch (url.pathname) {
				case "/.well-known/openid-configuration":
					json({
						issuer,
						authorization_endpoint: `${issuer}/authorize`,
						token_endpoint: `${issuer}/token`,
						userinfo_endpoint: `${issuer}/userinfo`,
						jwks_uri: `${issuer}/jwks`,
						response_types_supported: ["code"],
						id_token_signing_alg_values_supported: ["RS256"],
					});

					return;

				case "/jwks":
					json({ keys: [jwk] });

					return;

				case "/authorize": {
					provider.asked = url.searchParams;
					const user = url.searchParams.get("login");

					if (user === null) {
						const users = [...provider.accounts].map(([key, { name }]) => {
							url.searchParams.set("login", key);

							return `<p><a href="${url.href.replaceAll("&", "&amp;")}">${name}</a></p>`;
						});

						response
							.writeHead(200, { "content-type": "text/html" })
							.end(`<h1>Who are you?</h1>${users.join("")}`);

						return;
					}

					const code = randomUUID();
					codes.set(code, { user, asked: url.searchParams });
					const back = new URL(url.searchParams.get("redirect_uri") ?? "");
					back.search = new URLSearchParams({ code, state: url.searchParams.get("state") ?? "" }).toString();
					response.writeHead(302, { location: back.href }).end();

					return;
				}

				case "/token": {
					const body = new URLSearchParams(await textOf(request));
					const kept = codes.get(body.get("code") ?? "");
					codes.delete(body.get("code") ?? "");

					const proof = createHash("sha256")
						.update(body.get("code_verifier") ?? "")
						.digest("base64url");

					const wanted = `Basic ${Buffer.from(`${CLIENT}:${secret ?? ""}`).toString("base64")}`;

					if (secret !== undefined && request.headers.authorization !== wanted) {
						json({ error: "invalid_client" }, 401);

						return;
					}

					if (kept?.asked.get("code_challenge") !== proof) {
						json({ error: "invalid_grant" }, 400);

						return;
					}

					const { forge } = provider;
					delete provider.forge;
					const access = randomUUID();
					signedIn.set(access, kept.user);
					const { groups, ...claims } = claimsOf(kept.user);

					const inToken =
						provider.groupsAtUserinfo === true || groups === undefined ? claims : { ...claims, groups };

					const token = await new SignJWT({
						...inToken,
						nonce: forge === "nonce" ? "other" : kept.asked.get("nonce"),
					})
						.setProtectedHeader({ alg: "RS256", kid: "one" })
						.setIssuer(issuer)
						.setSubject(kept.user)
						.setAudience(forge === "audience" ? "someone-else" : CLIENT)
						.setIssuedAt()
						.setExpirationTime(forge === "expired" ? "-1h" : "5m")
						.sign(forge === "key" ? other.privateKey : privateKey);

					json({ access_token: access, token_type: "Bearer", expires_in: 300, id_token: token });

					return;
				}

				case "/userinfo": {
					const user = signedIn.get((request.headers.authorization ?? "").slice("Bearer ".length));
					json(user === undefined ? {} : { sub: user, ...claimsOf(user) }, user === undefined ? 401 : 200);

					return;
				}

				default:
					json({}, 404);
			}
		};

		answer().catch((error: unknown) => {
			json({ error: String(error) }, 500);
		});
	});

	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	const issuer = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

	const provider: FakeProvider = {
		issuer,
		accounts: new Map(Object.entries(accounts)),
		close: async () => {
			server.closeAllConnections();
			await new Promise((done) => server.close(done));
		},
	};

	return provider;
}

async function textOf(request: IncomingMessage): Promise<string> {
	const parts: Buffer[] = [];

	for await (const part of request) {
		parts.push(part as Buffer);
	}

	return Buffer.concat(parts).toString();
}
