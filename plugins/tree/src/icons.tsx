// The mark of a branch, which Pi Roam's own icons don't have.
import type { ReactNode } from "react";

export function BranchIcon(): ReactNode {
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
			<circle cx="4" cy="3.5" r="1.7" />
			<circle cx="4" cy="12.5" r="1.7" />
			<circle cx="12" cy="6" r="1.7" />
			<path d="M4 5.2v5.6M12 7.7c0 2.3-4 1.8-7.2 3.7" />
		</svg>
	);
}
