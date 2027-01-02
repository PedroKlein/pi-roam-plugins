import type { ReactNode } from "react";

interface ShapeProps {
	readonly children: ReactNode;
}

function Shape({ children }: ShapeProps): ReactNode {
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

export const BenchIcon = (): ReactNode => (
	<Shape>
		<path d="M2 6h12M3.5 6v7.5M12.5 6v7.5M5 6V3h6v3" />
	</Shape>
);

export const GoodIcon = (): ReactNode => (
	<Shape>
		<circle cx="8" cy="8" r="6" />
		<path d="m5.5 8.2 1.8 1.8 3.3-3.6" />
	</Shape>
);

export const BadIcon = (): ReactNode => (
	<Shape>
		<circle cx="8" cy="8" r="6" />
		<path d="m6 6 4 4M10 6l-4 4" />
	</Shape>
);

export const WarnIcon = (): ReactNode => (
	<Shape>
		<path d="M8 2.5 14 13H2zM8 6.5v3M8 11.2v.1" />
	</Shape>
);

export const NoneIcon = (): ReactNode => (
	<Shape>
		<circle cx="8" cy="8" r="6" />
		<path d="M5.5 8h5" />
	</Shape>
);
