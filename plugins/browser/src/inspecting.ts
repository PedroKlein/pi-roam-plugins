// What agent-browser tells of a page's insides, cut to what an agent needs: no headers, which carry cookies and tokens.
import { int, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type Answer, asText } from "./agent-browser.ts";

const LINES_MAX = 100;
const TEXT_MAX = 2000;

export const ConsoleLine = obj({ type: str(), text: str() });
export const NetworkRequest = obj({ method: str(), url: str(), type: str(), status: opt(int()) });

/** The page's uncaught errors, with where they happened. */
export function errorsOf(data: Answer): string[] {
	return rowsOf(data["errors"]).map(({ text }) => cut(text));
}

/** The page's last console messages. */
export function consoleOf(data: Answer): Static<typeof ConsoleLine>[] {
	return rowsOf(data["messages"]).map(({ type, text }) => ({ type: asText(type), text: cut(text) }));
}

/** The page's network requests. */
export function requestsOf(data: Answer): Static<typeof NetworkRequest>[] {
	return recordsOf(data["requests"]).map(({ method, url, resourceType, status }) => ({
		method: asText(method),
		url: cut(url),
		type: asText(resourceType),
		...(typeof status === "number" ? { status } : {}),
	}));
}

function rowsOf(rows: unknown): Answer[] {
	return recordsOf(rows).slice(-LINES_MAX);
}

function recordsOf(rows: unknown): Answer[] {
	return Array.isArray(rows) ? rows.filter((row): row is Answer => typeof row === "object" && row !== null) : [];
}

function cut(value: unknown): string {
	const text = asText(value);

	return text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX)}…` : text;
}
