// Two marks Pi Roam's own icons don't have: a list of steps, and a person drawn at the size of the steps' marks.
import type { ReactNode } from "react";

const LINE = {
	fill: "none",
	stroke: "currentColor",
	strokeLinecap: "round",
	strokeLinejoin: "round",
	strokeWidth: 1.5,
	viewBox: "0 0 16 16",
	width: "1em",
	height: "1em",
} as const;

export function PlanIcon(): ReactNode {
	return (
		<svg aria-hidden="true" {...LINE}>
			<path d="M2.5 4l1 1 2-2M2.5 11l1 1 2-2M8 4.5h6M8 11.5h6" />
		</svg>
	);
}

export function YoursIcon(): ReactNode {
	return (
		<svg aria-hidden="true" {...LINE}>
			<circle cx="8" cy="5" r="2.6" />
			<path d="M3 14c.4-3 2.4-4.4 5-4.4s4.6 1.4 5 4.4" />
		</svg>
	);
}
