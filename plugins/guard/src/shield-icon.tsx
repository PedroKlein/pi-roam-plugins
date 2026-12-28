import type { ReactNode, SVGProps } from "react";

/** Pi Roam gives plugins no plain shield. */
export function ShieldIcon(props: SVGProps<SVGSVGElement>): ReactNode {
	return (
		<svg aria-hidden="true" fill="none" height="1em" viewBox="0 0 24 24" width="1em" {...props}>
			<path
				d="M12 3 5 5.6V11c0 4.6 2.9 8.4 7 10 4.1-1.6 7-5.4 7-10V5.6L12 3Z"
				stroke="currentColor"
				strokeLinejoin="round"
				strokeWidth="1.9"
			/>
		</svg>
	);
}
