import type { ReactNode } from "react";

/** A branch that goes back into another: Pi Roam has no icon for a pull request. */
export function PullIcon(): ReactNode {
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
			<circle cx="4" cy="3.5" r="1.75" />
			<circle cx="4" cy="12.5" r="1.75" />
			<circle cx="12" cy="12.5" r="1.75" />
			<path d="M4 5.25v5.5M12 10.75V6a2 2 0 0 0-2-2H7.5M9.25 2.25 7.5 4l1.75 1.75" />
		</svg>
	);
}
