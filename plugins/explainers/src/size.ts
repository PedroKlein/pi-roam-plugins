import { type RefObject, useEffect, useState } from "react";

interface Size {
	readonly w: number;
	readonly h: number;
}

/** How large an element is now. */
export function useSize(of: RefObject<HTMLElement | null>): Size {
	const [size, setSize] = useState<Size>({ w: 0, h: 0 });

	useEffect(() => {
		const element = of.current;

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
	}, [of]);

	return size;
}
