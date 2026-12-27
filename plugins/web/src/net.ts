// Gets a page over HTTP. The address each host resolves to is checked, and the connection is made to that very address,
// at every redirect: a name can't point at the private network after the check. Server code only.
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import type { Duplex, Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

const REDIRECTS_MAX = 8;
const BYTES_MAX = 5_000_000;
const AGENT = "Mozilla/5.0 (compatible; pi-roam-web)";

/** What came back, after its redirects. */
export interface Fetched {
	readonly url: string;
	readonly status: number;
	readonly type: string;
	readonly body: Uint8Array;
}

/** The address is this machine's, or in its own network. */
export class PrivateAddressError extends Error {}

const PRIVATE = new BlockList();

for (const [net, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["224.0.0.0", 3],
] as const) {
	PRIVATE.addSubnet(net, prefix, "ipv4");
}

const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet("2000::", 3, "ipv6");

for (const [net, prefix] of [
	// Teredo, documentation and 6to4: they can carry a private IPv4 address.
	["2001::", 32],
	["2001:db8::", 32],
	["2002::", 16],
] as const) {
	PRIVATE.addSubnet(net, prefix, "ipv6");
}

/** Whether `address`, an IP address, is one that only this machine or its network reaches. */
export function isPrivate(address: string): boolean {
	if (isIP(address) === 4) {
		return PRIVATE.check(address, "ipv4");
	}

	return !PUBLIC_V6.check(address, "ipv6") || PRIVATE.check(address, "ipv6");
}

interface Target {
	readonly address: string;
	readonly family: number;
}

async function targetsOf(host: string, privateToo: boolean): Promise<readonly Target[]> {
	const bare = host.replace(/^\[|\]$/g, "");
	const family = isIP(bare);
	const targets = family === 0 ? await lookup(bare, { all: true }) : [{ address: bare, family }];

	if (!privateToo && targets.some(({ address }) => isPrivate(address))) {
		throw new PrivateAddressError(host);
	}

	return targets;
}

/** Gets `url`, following its redirects. */
export async function fetchPage(url: string, privateToo: boolean, signal: AbortSignal): Promise<Fetched> {
	let at = new URL(url);
	const cookies = new Map<string, string>();

	for (let hop = 0; hop <= REDIRECTS_MAX; hop += 1) {
		if (at.protocol !== "http:" && at.protocol !== "https:") {
			throw new Error(`${at.protocol} is no web address`);
		}

		const targets = await targetsOf(at.hostname, privateToo);
		signal.throwIfAborted();
		const cookie = cookies.get(at.host);
		const response = await get(at, targets, cookie, signal);
		const { statusCode = 0, headers } = response;

		if (statusCode < 300 || statusCode >= 400 || headers.location === undefined) {
			return { url: at.href, status: statusCode, type: headers["content-type"] ?? "", body: await bodyOf(response) };
		}

		response.destroy();
		const set = (headers["set-cookie"] ?? []).map((each) => each.split(";")[0] ?? "");

		if (set.length > 0) {
			cookies.set(at.host, [...(cookie === undefined ? [] : [cookie]), ...set].join("; "));
		}

		at = new URL(headers.location, at);
	}

	throw new Error("it redirects too many times");
}

async function get(
	url: URL,
	targets: readonly Target[],
	cookie: string | undefined,
	signal: AbortSignal,
): Promise<http.IncomingMessage> {
	return new Promise((resolve, reject) => {
		const request = (url.protocol === "https:" ? https : http).get(
			url,
			{
				signal,
				headers: {
					"user-agent": AGENT,
					accept: "text/html,application/xhtml+xml,text/markdown,text/plain,application/json;q=0.9,*/*;q=0.5",
					"accept-encoding": "gzip, deflate, br",
					"accept-language": "en,*;q=0.5",
					...(cookie === undefined ? {} : { cookie }),
				},
				lookup: (_host, options, done) => {
					const [first] = targets;

					if (options.all === true) {
						done(null, [...targets]);
					} else {
						done(null, first?.address ?? "", first?.family);
					}
				},
			},
			resolve,
		);

		request.on("error", reject);
	});
}

/** The body, unpacked, up to `BYTES_MAX`: the rest of a longer one is left. */
async function bodyOf(response: http.IncomingMessage): Promise<Uint8Array> {
	const chunks: Buffer[] = [];
	let size = 0;

	for await (const chunk of unpacked(response)) {
		chunks.push(chunk as Buffer);
		size += (chunk as Buffer).byteLength;

		if (size >= BYTES_MAX) {
			break;
		}
	}

	response.destroy();

	return Buffer.concat(chunks).subarray(0, BYTES_MAX);
}

const UNPACKERS: Readonly<Record<string, (() => Duplex) | undefined>> = {
	gzip: createGunzip,
	br: createBrotliDecompress,
	deflate: createInflate,
};

function unpacked(response: http.IncomingMessage): Readable {
	const unpack = UNPACKERS[response.headers["content-encoding"]?.toLowerCase() ?? ""]?.();

	if (unpack === undefined) {
		return response;
	}

	response.on("error", (error) => unpack.destroy(error));

	return response.pipe(unpack);
}
