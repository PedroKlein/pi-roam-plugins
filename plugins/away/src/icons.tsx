// Pi's icon set, as plugins may import it, has no cup and no bell.
import type { ReactElement, ReactNode } from "react";

export function CupIcon({ full }: { readonly full: boolean }): ReactElement {
	return (
		<Icon>
			<path d="M5 5h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" fill={full ? "currentColor" : undefined} />
			<path d="M16 6h1.5a2.5 2.5 0 0 1 0 5H16M4 20h14" />
		</Icon>
	);
}

export function BellIcon({ off }: { readonly off: boolean }): ReactElement {
	return (
		<Icon>
			{off ? (
				<path d="M4 4l16 16M8 8a5 5 0 0 0-1 3v6M5 17h10.5M9.5 6.67A5 5 0 0 1 17 11v3.5" />
			) : (
				<path d="M12 6V3.5M7 17v-6a5 5 0 0 1 10 0v6M5 17h14" />
			)}
			<path d="M10 20h4" />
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
			strokeWidth="1.8"
			viewBox="0 0 24 24"
			width="18"
		>
			{children}
		</svg>
	);
}
