// The marks Pi Roam's own icons don't have: a branch, and two side by side.
import type { ReactNode } from "react";

export function BranchIcon(): ReactNode {
	return (
		<Icon>
			<circle cx="4" cy="3.5" r="1.7" />
			<circle cx="4" cy="12.5" r="1.7" />
			<circle cx="12" cy="6" r="1.7" />
			<path d="M4 5.2v5.6M12 7.7c0 2.3-4 1.8-7.2 3.7" />
		</Icon>
	);
}

export function CompareIcon(): ReactNode {
	return (
		<Icon>
			<path d="M2 3h5v10H2zM9 3h5v10H9z" />
		</Icon>
	);
}

function Icon({ children }: { readonly children: ReactNode }): ReactNode {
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
			{children}
		</svg>
	);
}
