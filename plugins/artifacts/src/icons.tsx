// Marks Pi Roam's own icons don't have.
import type { ReactNode } from "react";

function Line({ d }: { readonly d: string }): ReactNode {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="1em"
			stroke="currentColor"
			strokeWidth="2"
			viewBox="0 0 24 24"
			width="1em"
		>
			<path d={d} />
		</svg>
	);
}

export function CommentIcon(): ReactNode {
	return <Line d="M4 5h16v11H9l-5 4z" />;
}

export function SystemIcon(): ReactNode {
	return <Line d="M4 4h7v7H4zM13 13h7v7h-7zM16.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM7.5 13l3.5 7H4z" />;
}
