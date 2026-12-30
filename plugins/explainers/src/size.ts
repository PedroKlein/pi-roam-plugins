import { useEffect, useState } from "react";

interface Size {
	readonly w: number;
	readonly h: number;
}

interface Measured extends Size {
	readonly ref: (element: HTMLElement | null) => void;
}

/** How large an element is now. It may come later than the component that asks: `ref` hears of it. */
export function useSize(): Measured {
	const [element, ref] = useState<HTMLElement | null>(null);
	const [size, setSize] = useState<Size>({ w: 0, h: 0 });

	useEffect(() => {
		if (element === null) {
			return undefined;
		}

		const watch = new ResizeObserver(([entry]) => {
			setSize({ w: entry?.contentRect.width ?? 0, h: entry?.contentRect.height ?? 0 });
		});

		watch.observe(element);

		return () => {
			watch.disconnect();
		};
	}, [element]);

	return { ...size, ref };
}
