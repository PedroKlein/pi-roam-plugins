// What a failed request says of its provider, from its HTTP status and pi-ai's own reading of the error.
import { type AssistantMessage, isRetryableAssistantError } from "@earendil-works/pi-roam/v1/worker";
import type { Failure } from "../contract.ts";

/** An HTTP answer as pi-ai's request code reports it. */
export interface Answer {
	readonly status: number;
	readonly headers: Readonly<Record<string, string>>;
}

/** Limits by their words, for providers that answer them with a status of their own (pi-ai calls these final). */
const LIMIT = /quota|billing|usage.?limit|budget|cap.?exceeded|insufficient.?(?:credit|balance|funds)|allowance/i;

/** Used-up balances and spending limits that come with 400, which else means a wrong request. */
const LIMIT_AS_400 = /credit balance is too low|your specified (?:workspace )?API usage limits|out of extra usage/i;

/** A refused key stays refused until a person changes it. Trying it again once an hour is enough. */
const REFUSED_MS = 3_600_000;

const REASON_MAX = 300;

/** What `error` (and the HTTP `answer` before it, if any) says of its provider; `undefined`: nothing, the request is at fault. */
export function failureOf(error: AssistantMessage, answer: Answer | undefined): Failure | undefined {
	const text = error.errorMessage ?? "";
	const reason = saidIn(text).slice(0, REASON_MAX);
	const status = answer !== undefined && answer.status >= 400 ? answer.status : undefined;

	if (
		status === 402 ||
		((status === undefined || status === 403 || status === 429) && LIMIT.test(text)) ||
		(status === 400 && LIMIT_AS_400.test(text))
	) {
		return { kind: "limit", reason };
	}

	if (status === 401) {
		return {
			kind: "transient",
			reason: `its key or sign-in was refused. ${reason}`,
			retryAfterMs: REFUSED_MS,
		};
	}

	if (
		status === 429 ||
		status === 408 ||
		(status !== undefined && status >= 500) ||
		isRetryableAssistantError(error)
	) {
		const retryAfterMs = retryAfter(answer);

		return { kind: "transient", reason, ...(retryAfterMs === undefined ? {} : { retryAfterMs }) };
	}

	return undefined;
}

/** The sentence of an error that carries its provider's JSON answer (`402: {"message":"…"}`); any other text as it is. */
function saidIn(text: string): string {
	const said = /"message"\s*:\s*("(?:[^"\\]|\\.)+")/.exec(text)?.[1];

	try {
		return said === undefined ? text : (JSON.parse(said) as string);
	} catch {
		return text;
	}
}

/** The wait an answer's `retry-after` asks for, in seconds or as a date. */
function retryAfter(answer: Answer | undefined): number | undefined {
	const value = answer?.headers["retry-after"];

	if (value === undefined) {
		return undefined;
	}

	const wait = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();

	return Number.isFinite(wait) && wait > 0 ? Math.round(wait) : undefined;
}
