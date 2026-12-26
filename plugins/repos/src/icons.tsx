// A mark Pi Roam's own icons don't have: a branch, for repos.
import type { ReactNode } from "react";

export function RepoIcon(): ReactNode {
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
			<circle cx="12" cy="3.5" r="1.7" />
			<path d="M4 5.2V14M12 5.2c0 3.6-3 4.3-8 4.8" />
		</svg>
	);
}
