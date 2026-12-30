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

export function MockupIcon(): ReactNode {
	return <Line d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />;
}

export function MoveIcon(): ReactNode {
	return <Line d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />;
}

export function CommentIcon(): ReactNode {
	return <Line d="M4 5h16v11H9l-5 4z" />;
}

export function NoteIcon(): ReactNode {
	return <Line d="M5 4h14v10l-5 6H5zM14 20v-6h5" />;
}

export function PlayIcon(): ReactNode {
	return <Line d="M8 5v14l11-7z" />;
}

export function SystemIcon(): ReactNode {
	return <Line d="M4 4h7v7H4zM13 13h7v7h-7zM16.5 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM7.5 13l3.5 7H4z" />;
}
