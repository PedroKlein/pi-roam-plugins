// Icons that Pi has none for, drawn as its own are.
import type { ReactNode } from "react";

/** A target: a focus. */
export function TargetIcon(): ReactNode {
	return (
		<Icon>
			<circle cx="12" cy="12" r="8.5" />
			<circle cx="12" cy="12" r="4.5" />
			<circle cx="12" cy="12" fill="currentColor" r="1" />
		</Icon>
	);
}

/** A moon: rest. */
export function MoonIcon(): ReactNode {
	return (
		<Icon>
			<path d="M19.5 14.2A8 8 0 1 1 9.8 4.5a6.5 6.5 0 0 0 9.7 9.7z" />
		</Icon>
	);
}

/** Two bars: pause. */
export function PauseIcon(): ReactNode {
	return (
		<Icon>
			<path d="M8.5 5.5v13M15.5 5.5v13" />
		</Icon>
	);
}

/** A triangle: go on. */
export function PlayIcon(): ReactNode {
	return (
		<Icon>
			<path d="M8 5.5l10.5 6.5L8 18.5z" />
		</Icon>
	);
}

/** A cup: a break. */
export function CupIcon(): ReactNode {
	return (
		<Icon>
			<path d="M5 9.5h11V14a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14zM16 11h1.7a2 2 0 0 1 0 4H16M8.5 3.5v3M12.5 3.5v3" />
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
