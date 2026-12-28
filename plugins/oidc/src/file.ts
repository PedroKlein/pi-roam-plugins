import { arr, bool, map, num, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type ConfigState, defineConfigFile } from "@earendil-works/pi-roam/v1/server";

/** The most providers that work at once. */
export const PROVIDERS_MAX = 16;

const Provider = obj({
	title: str({ min: 1, max: 60 }),
	issuer: str({ min: 1 }),
	clientId: str({ min: 1 }),
	/** The server's variable that holds the client secret, never the secret itself. */
	clientSecret: opt(str({ pattern: "^\\$[A-Za-z_][A-Za-z0-9_]*$" })),
	/** Asked for besides `openid` and `profile`. */
	scopes: opt(arr(str({ min: 1 }))),
	groupsClaim: opt(str({ min: 1 })),
	/** The groups that let someone in, by what the provider calls them. */
	groups: map(
		obj({
			name: str({ min: 1, max: 200 }),
			/** The role its people have at Global. Without one, Share gives them theirs. */
			role: opt(oneOf("viewer", "participant", "editor", "admin")),
		}),
	),
});

const Content = obj({
	/** How long a sign-in lasts, whatever a person does meanwhile. */
	signInHours: opt(num({ min: 0.001, max: 24 })),
	/** Keeps everyone but owners, and the agents of sessions others write in, off This device. */
	onlyOwnersUseThisDevice: opt(bool()),
	providers: map(Provider),
});

type Content = Static<typeof Content>;

/** The settings: read only from the device policy's folder, which only an administrator of the computer can change. */
export const OidcFile = defineConfigFile({
	name: "pedroklein.oidc.json",
	format: "jsonc",
	schema: Content,
	display: { "/signInHours": "value", "/onlyOwnersUseThisDevice": "value", "/providers": "value" },
	reporters: [],
});

/** One group of a provider. */
export interface ProviderGroup {
	readonly claim: string;
	readonly name: string;
	readonly role: "viewer" | "participant" | "editor" | "admin" | null;
}

/** What makes a provider unusable. */
export type Fault =
	| { readonly kind: "bad-key" | "too-many" }
	| { readonly kind: "no-secret"; readonly what: string }
	| { readonly kind: "same-name"; readonly what: string };

/** A provider of the file. */
export interface Provider {
	readonly key: string;
	/** Its name as a way to sign in, and as the source of its groups. */
	readonly way: string;
	readonly title: string;
	readonly issuer: string;
	readonly clientId: string;
	readonly secret: string | undefined;
	readonly scopes: readonly string[];
	readonly groupsClaim: string;
	readonly groups: readonly ProviderGroup[];
	readonly faults: readonly Fault[];
}

/** What the file asks for. */
export interface Setup {
	/** `held`: it can't be read now, and what it said before counts. `unreadable`: nothing is known of it. */
	readonly file: "none" | "read" | "held" | "unreadable";
	readonly hours: number;
	readonly onlyOwners: boolean;
	readonly providers: readonly Provider[];
}

export const WAY_PREFIX = "oidc-";

/** What the file says now. One that can't be read never opens Roam's own ways again. */
export function setupOf({ layers: { admin } }: ConfigState<Content, Content>): Setup {
	if (admin.kind === "absent") {
		return { file: "none", hours: 24, onlyOwners: false, providers: [] };
	}

	const content = admin.kind === "read" ? admin.value : admin.held?.value;
	const unread = content === undefined ? "unreadable" : "held";
	const names = new Set<string>();

	return {
		file: admin.kind === "read" ? "read" : unread,
		hours: content?.signInHours ?? 24,
		onlyOwners: content?.onlyOwnersUseThisDevice ?? false,
		providers: Object.entries(content?.providers ?? {}).map(([key, provider], at) => {
			const { title, issuer, clientId, clientSecret, scopes = [], groupsClaim = "groups" } = provider;

			const groups = Object.entries(provider.groups).map(([claim, { name, role = null }]) => ({
				claim,
				name,
				role,
			}));

			const secret = clientSecret === undefined ? undefined : process.env[clientSecret.slice(1)];
			const faults: Fault[] = [];

			if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(key)) {
				faults.push({ kind: "bad-key" });
			}

			if (at >= PROVIDERS_MAX) {
				faults.push({ kind: "too-many" });
			}

			if (clientSecret !== undefined && (secret ?? "") === "") {
				faults.push({ kind: "no-secret", what: clientSecret });
			}

			for (const { name } of groups) {
				if (names.has(name)) {
					faults.push({ kind: "same-name", what: name });
				}

				names.add(name);
			}

			return {
				key,
				way: `${WAY_PREFIX}${key}`,
				title,
				issuer,
				clientId,
				secret,
				scopes,
				groupsClaim,
				groups,
				faults,
			};
		}),
	};
}
