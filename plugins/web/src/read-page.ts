// Reads one page: gets it, and tells its text or why there is none. Server code only.
import type { WhyUnread } from "../contract.ts";
import { type PageText, textOfHtml } from "./html.ts";
import { type Fetched, fetchPage, PrivateAddressError } from "./net.ts";

const TIMEOUT_MS = 20_000;
/** What is kept of a page's text. */
const TEXT_MAX = 300_000;
/** A page with a password field and less text than this is its sign-in form. */
const FORM_ONLY = 1500;

const SIGN_IN_PATH = /\/(log-?in|sign-?in|sso|auth(orize)?|oauth2?|session\/new)\b/i;

const CHALLENGE =
	/just a moment|attention required|verify(ing)? (that )?you are (a )?human|enable javascript and cookies|captcha/i;

export type ReadPage =
	| { readonly kind: "read"; readonly url: string; readonly page: Omit<PageText, "asksPassword"> }
	| { readonly kind: "unread"; readonly why: WhyUnread };

const unread = (why: WhyUnread): ReadPage => ({ kind: "unread", why });

export async function readPage(url: string, privateToo: boolean, signal?: AbortSignal): Promise<ReadPage> {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	let got: Fetched;

	try {
		got = await fetchPage(url, privateToo, signal === undefined ? timeout : AbortSignal.any([signal, timeout]));
	} catch (error) {
		signal?.throwIfAborted();

		return unread(error instanceof PrivateAddressError ? "private" : "no-answer");
	}

	const type = got.type.split(";")[0]?.trim().toLowerCase() ?? "";
	const isHtml = type === "text/html" || type === "application/xhtml+xml" || type === "";
	const isText = isHtml || type.startsWith("text/") || /[/+](json|xml|yaml|javascript)$/.test(type);
	const body = isText ? decode(got) : "";
	const page: PageText = isHtml ? textOfHtml(body) : { title: "", text: body.trim(), asksPassword: false };
	const wentToSignIn = SIGN_IN_PATH.test(new URL(got.url).pathname) && !SIGN_IN_PATH.test(new URL(url).pathname);

	if (
		got.status === 401 ||
		got.status === 407 ||
		wentToSignIn ||
		(page.asksPassword && page.text.length < FORM_ONLY)
	) {
		return unread("sign-in");
	}

	if (got.status === 403 || got.status === 429 || (got.status === 503 && CHALLENGE.test(page.title + page.text))) {
		return unread("blocked");
	}

	if (got.status === 404 || got.status === 410) {
		return unread("gone");
	}

	if (got.status >= 400) {
		return unread("no-answer");
	}

	if (!isText) {
		return unread("not-text");
	}

	if (page.text === "") {
		return unread("empty");
	}

	const { title, date, text } = page;

	return {
		kind: "read",
		url: got.url,
		page: { title, ...(date === undefined ? {} : { date }), text: text.slice(0, TEXT_MAX) },
	};
}

function decode({ type, body }: Fetched): string {
	const start = new TextDecoder("latin1").decode(body.subarray(0, 2048));

	const charset =
		/charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(start)?.[1];

	try {
		return new TextDecoder(charset ?? "utf-8").decode(body);
	} catch {
		return new TextDecoder().decode(body);
	}
}
