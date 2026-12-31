// Icons that Pi has none for, drawn as its own are.
import type { ReactNode } from "react";

/** An arrow to the right: work on its way. */
export function SendIcon(): ReactNode {
	return (
		<Icon>
			<path d="M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5" />
		</Icon>
	);
}

/** An hourglass: what goes away by itself. */
export function HourglassIcon(): ReactNode {
	return (
		<Icon>
			<path d="M6.5 4h11M6.5 20h11M8 4v3.5l4 4.5 4-4.5V4M8 20v-3.5l4-4.5 4 4.5V20" />
		</Icon>
	);
}

function Icon({ children }: { readonly children: ReactNode }): ReactNode {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="24"
			stroke="currentColor"
			strokeLinejoin="round"
			strokeWidth="1.75"
			viewBox="0 0 24 24"
			width="24"
		>
			{children}
		</svg>
	);
}
