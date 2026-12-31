import type { ReactNode } from "react";

function Icon({ d }: { readonly d: string }): ReactNode {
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
			<path d={d} />
		</svg>
	);
}

export function BranchIcon(): ReactNode {
	return (
		<Icon d="M4.5 5.5v5M4.5 5.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM4.5 14a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM11.5 6.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5ZM11.5 6.5c0 2.5-2 3-4 3.25-1.5.2-3 .5-3 1" />
	);
}

export function BellIcon(): ReactNode {
	return <Icon d="M4 11.5V7a4 4 0 0 1 8 0v4.5M2.75 11.5h10.5M6.75 13.75h2.5" />;
}

export function WindowIcon(): ReactNode {
	return <Icon d="M2 3.25h12v9.5H2zM2 6h12" />;
}

export function CopyIcon(): ReactNode {
	return <Icon d="M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3" />;
}
