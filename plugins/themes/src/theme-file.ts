import { arr, checkValue, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";

const Color = str({ pattern: "^#[0-9a-fA-F]{6}$" });

const Syntax = obj(
	{
		keyword: opt(Color),
		string: opt(Color),
		number: opt(Color),
		comment: opt(Color),
		type: opt(Color),
		function: opt(Color),
	},
	{ open: true },
);

const Semantic = obj(
	{
		bg: Color,
		fg: Color,
		muted: Color,
		accent: Color,
		error: Color,
		warning: Color,
		ok: Color,
		info: opt(Color),
		border: opt(Color),
		bg_alt: opt(Color),
		syntax: opt(Syntax),
	},
	{ open: true },
);

const ThemeFile = obj(
	{
		appearance: oneOf("light", "dark"),
		palette: obj({ ansi: arr(Color, { min: 16, max: 16 }), semantic: Semantic }, { open: true }),
	},
	{ open: true },
);

type Theme = Static<typeof ThemeFile>;

/** The page root's CSS properties for a `theme.json` of the themes CLI; throws when the text isn't one. */
export function stylesOf(text: string): Record<string, string> {
	const file: unknown = JSON.parse(text);
	const problem = checkValue(ThemeFile, file);

	if (problem !== undefined) {
		throw new Error(`not a theme.json: ${JSON.stringify(problem)}`);
	}

	return styles(file as Theme);
}

function styles({ appearance, palette }: Theme): Record<string, string> {
	const { bg, fg, muted, accent, error, warning, ok, ...optional } = palette.semantic;
	const { info = accent, border = muted, bg_alt: surface = mix(bg, 95, "#000000"), syntax = {} } = optional;
	const [, red, green, yellow, blue, magenta, cyan] = palette.ansi as [string, ...string[]];
	const secondary = mix(fg, 80, bg);

	const colors: Record<string, string | undefined> = {
		"background-canvas": bg,
		"background-surface": surface,
		"background-activity": mix(fg, 4, "transparent"),
		"background-skeleton": mix(fg, 12, bg),
		"background-switch": muted,
		"background-switch-knob": bg,
		"text-primary": fg,
		"text-secondary": secondary,
		"text-link": accent,
		"text-on-primary-fill": bg,
		"text-on-secondary-fill": secondary,
		"text-on-inverse-fill": bg,
		"icon-on-selected-fill": bg,
		"border-primary": muted,
		"border-secondary": border,
		"border-edge": mix(fg, 12, "transparent"),
		"focus-ring": accent,
		"focus-ring-negative": error,
		"focus-ring-positive": ok,
		"focus-ring-warning": warning,
		"focus-halo": mix(accent, 45, "transparent"),
		"focus-halo-negative": mix(error, 45, "transparent"),
		"logo-earendil": fg,
		"logo-monochrome": fg,
		"logo-wordmark": fg,
		"text-code": fg,
		"text-code-comment": syntax.comment ?? muted,
		"text-code-punctuation": secondary,
		"text-code-keyword": syntax.keyword ?? magenta,
		"text-code-function": syntax.function ?? blue,
		"text-code-variable": cyan,
		"text-code-string": syntax.string ?? green,
		"text-code-number": syntax.number ?? yellow,
		"text-code-type": syntax.type ?? yellow,
		"text-message-sender-1": blue,
		"text-message-sender-2": red,
		"text-message-sender-3": green,
		"text-message-sender-4": magenta,
		"text-message-sender-5": cyan,
		"text-message-sender-6": yellow,
		...solid("background-fill-primary", accent, fg),
		...solid("background-fill-selected", accent, fg),
		...solid("background-fill-primary-neutral", muted, fg),
		...solid("background-fill-inverse", fg, bg),
		...tinted("background-fill-secondary", fg, bg, [7, 11, 15]),
		...ghost("background-fill-ghost", accent),
		...ghost("background-fill-ghost-neutral", fg),
	};

	for (const [role, color] of Object.entries({ information: info, negative: error, positive: ok, warning })) {
		Object.assign(colors, {
			[`text-${role}`]: color,
			[`text-on-secondary-fill-${role}`]: color,
			[`border-${role}`]: color,
			...solid(`background-fill-primary-${role}`, color, fg),
			...tinted(`background-fill-secondary-${role}`, color, bg, [16, 22, 28]),
			...ghost(`background-fill-ghost-${role}`, color),
		});
	}

	const properties = Object.entries(colors).flatMap(([name, color]) =>
		color === undefined ? [] : [[`--semantic-color-${name}`, color] as const],
	);

	return { "color-scheme": appearance, ...Object.fromEntries(properties) };
}

function solid(name: string, color: string, towards: string): Record<string, string> {
	return { [name]: color, [`${name}-hover`]: mix(color, 88, towards), [`${name}-active`]: mix(color, 78, towards) };
}

function tinted(
	name: string,
	color: string,
	on: string,
	[rest, hover, active]: readonly [number, number, number],
): Record<string, string> {
	return {
		[name]: mix(color, rest, on),
		[`${name}-hover`]: mix(color, hover, on),
		[`${name}-active`]: mix(color, active, on),
	};
}

function ghost(name: string, color: string): Record<string, string> {
	return { [`${name}-hover`]: mix(color, 9, "transparent"), [`${name}-active`]: mix(color, 16, "transparent") };
}

function mix(color: string, percent: number, other: string): string {
	return `color-mix(in oklab, ${color} ${String(percent)}%, ${other})`;
}
