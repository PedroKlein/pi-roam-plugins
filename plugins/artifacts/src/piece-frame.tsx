// A piece of HTML drawn with a design system: a part in its states, or a good screen, small.
import { type ReactNode, useState } from "react";
import type { Style } from "../share/looks.ts";
import { Frame } from "./frame.tsx";

/** Frames `html`: as high as it gets, or `size` shown at the scale `k`. */
export function PieceFrame({
	html,
	style,
	isOther,
	title,
	size,
	k = 1,
}: {
	readonly html: string;
	readonly style: Style;
	readonly isOther: boolean;
	readonly title: string;
	readonly size?: { readonly w: number; readonly h: number };
	readonly k?: number;
}): ReactNode {
	const [height, setHeight] = useState(0);
	const box = size === undefined ? { width: "100%", height } : { width: size.w * k, height: size.h * k };
	const paper = size === undefined ? {} : { width: size.w, height: size.h, transform: `scale(${String(k)})` };
	const drawn = size === undefined ? `<style>body{min-height:0;background:none}</style>${html}` : html;

	return (
		<div style={{ ...box, overflow: "hidden" }}>
			<div style={{ position: "relative", inlineSize: "100%", blockSize: "100%", transformOrigin: "0 0", ...paper }}>
				<Frame
					isOther={isOther}
					load={async () => Promise.resolve(drawn)}
					onDrawn={(now) => {
						setHeight(now.height);
					}}
					style={style}
					title={title}
					version={drawn}
				/>
			</div>
		</div>
	);
}
