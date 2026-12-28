// A mark Pi Roam's own icons don't have: a box.
import type { ReactNode } from "react";

export function BoxIcon(): ReactNode {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="1em"
			stroke="currentColor"
			strokeLinejoin="round"
			strokeWidth={1.4}
			viewBox="0 0 16 16"
			width="1em"
		>
			<path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5zM2.5 5 8 8.2 13.5 5M8 8.2v6" />
		</svg>
	);
}
