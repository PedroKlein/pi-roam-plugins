// The coordinator's icon: one that hands work to others.
import type { ReactNode } from "react";

const LINES = "M12 7.5V12M5 16.5V12h14v4.5";

const DOTS = [
	[12, 5],
	[5, 19],
	[19, 19],
] as const;

export function CoordinatorIcon(): ReactNode {
	return (
		<svg
			aria-hidden="true"
			data-coordinator-icon=""
			fill="none"
			height="24"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth="1.75"
			viewBox="0 0 24 24"
			width="24"
		>
			{DOTS.map(([x, y]) => (
				<circle cx={x} cy={y} key={x} r="2.5" />
			))}
			<path d={LINES} />
		</svg>
	);
}

/** The icon for a style sheet. */
export const ICON_URL = `data:image/svg+xml,${encodeURIComponent(
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${DOTS.map(
		([x, y]) => `<circle cx="${String(x)}" cy="${String(y)}" r="2.5"/>`,
	).join("")}<path d="${LINES}"/></svg>`,
)}`;
