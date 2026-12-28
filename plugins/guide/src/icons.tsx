import type { ReactNode } from "react";

export function PlayIcon(): ReactNode {
	return (
		<svg aria-hidden="true" fill="currentColor" height="34" viewBox="0 0 24 24" width="34">
			<path d="M8 5v14l11-7z" />
		</svg>
	);
}

export function DashIcon(): ReactNode {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="16"
			stroke="currentColor"
			strokeWidth="2"
			viewBox="0 0 24 24"
			width="16"
		>
			<path d="M5 12h14" />
		</svg>
	);
}
