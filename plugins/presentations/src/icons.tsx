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

export function DeckIcon(): ReactNode {
	return <Line d="M3 5h18v11H3zM12 16v4M8 20h8" />;
}

export function CommentIcon(): ReactNode {
	return <Line d="M4 5h16v11H9l-5 4z" />;
}

export function PlayIcon(): ReactNode {
	return <Line d="M8 5v14l11-7z" />;
}

export function GridIcon(): ReactNode {
	return <Line d="M4 5h7v5H4zM13 5h7v5h-7zM4 14h7v5H4zM13 14h7v5h-7z" />;
}

export function FullIcon(): ReactNode {
	return <Line d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />;
}
