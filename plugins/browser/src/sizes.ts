// The sizes the browser's window can take. It has a size of its own, not the pane's: the agents see the same page
// whatever the pane's shape.

/** The windows to choose from, in CSS pixels. */
export const SIZES = {
	desktop: { width: 1280, height: 800 },
	tablet: { width: 820, height: 1180 },
	phone: { width: 390, height: 844 },
} as const;

export type SizeName = keyof typeof SIZES;

export const SIZE_NAMES = ["desktop", "tablet", "phone"] as const satisfies readonly SizeName[];

/** agent-browser's arguments that give the window size `name`. */
export function sizeArgs(name: SizeName): string[] {
	const { width, height } = SIZES[name];

	return ["set", "viewport", String(width), String(height)];
}

/** The size a window `width` wide has, if it is one of them. */
export function sizeOfWidth(width: unknown): SizeName | undefined {
	return SIZE_NAMES.find((name) => SIZES[name].width === width);
}
