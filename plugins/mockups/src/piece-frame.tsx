// A piece of HTML drawn with a design system, in the same sandboxed frame as a screen: a part in its states, or a good
// screen, small.
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { FRAME, type Style } from "../contract.ts";
import { drawnFrom } from "./drawn.ts";
import { CHANNEL, type FromFrame, type ToFrame } from "./frame-talk.ts";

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
	const frame = useRef<HTMLIFrameElement>(null);
	const [isReady, setReady] = useState(false);
	const [height, setHeight] = useState(0);

	const draw = useEffectEvent(async (): Promise<void> => {
		const drawn = await drawnFrom(html, "plain", { stage: "session", title, style, isOther });

		const message: ToFrame = {
			kind: "draw",
			html: drawn.html,
			head: size === undefined ? `${drawn.head}\nbody{min-height:0;background:none}` : drawn.head,
			scheme: drawn.scheme,
			values: {},
		};

		frame.current?.contentWindow?.postMessage(message, "*");
	});

	useEffect(() => {
		const listen = ({ source, data }: MessageEvent<FromFrame & { readonly channel?: unknown }>): void => {
			if (source !== frame.current?.contentWindow || data.channel !== CHANNEL) {
				return;
			}

			if (data.kind === "ready") {
				setReady(true);
			} else if (data.kind === "drawn") {
				setHeight(data.height);
			}
		};

		window.addEventListener("message", listen);

		return () => {
			window.removeEventListener("message", listen);
		};
	}, []);

	const key = JSON.stringify([html, style, isOther]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: draws again whenever what it shows changes
	useEffect(() => {
		if (isReady) {
			void draw();
		}
	}, [isReady, key]);

	const box = size === undefined ? { width: "100%", height } : { width: size.w * k, height: size.h * k };
	const paper = size === undefined ? {} : { width: size.w, height: size.h, transform: `scale(${String(k)})` };

	return (
		<div style={{ ...box, overflow: "hidden" }}>
			<iframe
				data-drawn={height > 0}
				ref={frame}
				sandbox="allow-scripts"
				src={FRAME}
				style={{ display: "block", border: 0, width: "100%", height: "100%", transformOrigin: "0 0", ...paper }}
				tabIndex={-1}
				title={title}
			/>
		</div>
	);
}
