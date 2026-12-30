// Marks Pi Roam's own icons don't have.
import type { ReactNode } from "react";

export { CloseIcon } from "@earendil-works/pi-roam/v1/web";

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

export function ExplainerIcon(): ReactNode {
	return <Line d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.8.8-1 1.500-1 2H9c0-.5-.2-1.200-1-2z" />;
}

export function AskIcon(): ReactNode {
	return <Line d="M9 9a3 3 0 1 1 4 2.800c-.7.4-1 1-1 1.700v.5M12 17.500v.5" />;
}

export function RecordedIcon(): ReactNode {
	return <Line d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />;
}

export function ChangedIcon(): ReactNode {
	return <Line d="M12 4 2.500 20h19zM12 10v5M12 17v1" />;
}
