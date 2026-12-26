// Pi's icon set, as plugins may import it, has no cup and no bell.
import type { ReactElement, ReactNode } from "react";

export function CupIcon(): ReactElement {
	return (
		<Icon>
			<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
			<path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
			<path d="M8 3v3M12 3v3" />
		</Icon>
	);
}

export function BellIcon({ off }: { readonly off: boolean }): ReactElement {
	return (
		<Icon>
			<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
			<path d="M10 21h4" />
			{off ? <path d="M4 4l16 16" /> : null}
		</Icon>
	);
}

function Icon({ children }: { readonly children: ReactNode }) {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="18"
			stroke="currentColor"
			strokeLinecap="round"
			strokeLinejoin="round"
			strokeWidth="1.8"
			viewBox="0 0 24 24"
			width="18"
		>
			{children}
		</svg>
	);
}
