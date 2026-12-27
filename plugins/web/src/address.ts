// Web addresses, as the plugin compares and shows them. Shared by every facet.

const TRACKING = /^(utm_\w+|fbclid|gclid|mc_eid|ref_src)$/;

/** `text` as one web address, or nothing: `example.com/a` counts, words don't. */
export function addressIn(text: string): string | undefined {
	const typed = text.trim();

	if (/\s/.test(typed)) {
		return undefined;
	}

	if (/^https?:\/\//i.test(typed)) {
		return URL.parse(typed)?.href;
	}

	return /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]|$)/i.test(typed)
		? URL.parse(`https://${typed}`)?.href
		: undefined;
}

/** What makes two addresses the same page: no fragment, no tracking, no last slash. */
export function pageOf(url: string): string {
	const parsed = URL.parse(url);

	if (parsed === null) {
		return url;
	}

	parsed.hash = "";

	for (const name of [...parsed.searchParams.keys()]) {
		if (TRACKING.test(name)) {
			parsed.searchParams.delete(name);
		}
	}

	return parsed.href.replace(/\/$/, "");
}

/** The site of `url`, as people name it. */
export function siteOf(url: string): string {
	return URL.parse(url)?.host.replace(/^www\./, "") ?? url;
}

/** `url` without its scheme, for a line of text. */
export function shortAddress(url: string): string {
	return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}
