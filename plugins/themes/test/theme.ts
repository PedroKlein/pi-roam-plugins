/** A `theme.json` with only the slots the themes CLI requires, `semantic` over them. */
export function themeFile(semantic: Readonly<Record<string, unknown>> = {}): string {
	return JSON.stringify({
		appearance: "dark",
		palette: {
			ansi: Array.from({ length: 16 }, () => "#808080"),
			semantic: {
				bg: "#101010",
				fg: "#e0e0e0",
				muted: "#707070",
				accent: "#4080ff",
				error: "#ff4040",
				warning: "#ffc040",
				ok: "#40c040",
				...semantic,
			},
		},
	});
}
