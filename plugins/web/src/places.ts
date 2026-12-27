// The countries and languages a search can be kept to, as Brave's API names them, and their names in English.

const countries = new Intl.DisplayNames("en", { type: "region" });
const languages = new Intl.DisplayNames("en", { type: "language", languageDisplay: "standard" });

/** Each with its name, in the order of the names. */
const byName = (codes: readonly string[], nameOf: (code: string) => string) =>
	codes.map((code) => [code, nameOf(code)] as const).sort(([, a], [, b]) => a.localeCompare(b, "en"));

export const COUNTRIES = byName(
	[
		"AR",
		"AU",
		"AT",
		"BE",
		"BR",
		"CA",
		"CL",
		"CN",
		"DK",
		"FI",
		"FR",
		"DE",
		"GR",
		"HK",
		"IN",
		"ID",
		"IT",
		"JP",
		"KR",
	].concat([
		"MY",
		"MX",
		"NL",
		"NZ",
		"NO",
		"PH",
		"PL",
		"PT",
		"RU",
		"SA",
		"ZA",
		"ES",
		"SE",
		"CH",
		"TW",
		"TR",
		"GB",
		"US",
	]),
	(code) => countries.of(code) ?? code,
);

/** Those Brave and SearXNG both take. */
export const LANGUAGES = byName(
	[
		"en",
		"ar",
		"bg",
		"ca",
		"cs",
		"da",
		"de",
		"el",
		"es",
		"et",
		"fi",
		"fr",
		"he",
		"hr",
		"hu",
		"it",
		"ko",
		"lt",
		"lv",
	].concat(["nl", "pl", "pt-br", "pt-pt", "ro", "ru", "sk", "sl", "sv", "th", "tr", "uk", "vi"]),
	(code) => languages.of(code) ?? code,
);
