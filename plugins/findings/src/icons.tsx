import type { ReactNode } from "react";

/** A flag: Pi Roam has none. */
export function FlagIcon(): ReactNode {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="1em"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth={1.5}
			viewBox="0 0 16 16"
			width="1em"
		>
			<path d="M4 14V2.5M4 3h8l-2 3 2 3H4" />
		</svg>
	);
}
