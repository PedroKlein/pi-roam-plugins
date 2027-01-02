// A piece in its sandboxed frame. A new version loads behind the one shown and takes its place once it is drawn, so
// nothing blinks and the other pieces don't load again.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useEffect, useEffectEvent, useImperativeHandle, useRef, useState } from "react";
import { FRAME } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Part } from "../share/contract.ts";
import type { Drawing, FrameProps, Values } from "../share/drawing.tsx";
import { schemeOf } from "../share/dress.ts";
import type { Style } from "../share/looks.ts";
import type { FoundPart } from "../share/web.tsx";
import { dressFor } from "./dress.ts";
import styles from "./frame.module.css";
import { CHANNEL, type FromFrame, type ToFrame } from "./frame-talk.ts";
import { loadKit } from "./kit-loaded.ts";

const NO_VALUES: Values = {};
const keys = new WeakMap<Style, string>();

/** Tells looks apart: the same for the same values. */
function keyOf(style: Style): string {
	const kept = keys.get(style) ?? JSON.stringify(style);
	keys.set(style, kept);

	return kept;
}

export function Frame(props: FrameProps): ReactNode {
	const { version, style, isOther = false } = props;
	const wanted = `${version} ${String(isOther)} ${keyOf(style)}`;
	const [shown, setShown] = useState<{ readonly key: string; readonly props: FrameProps }>();
	const layers = shown === undefined || shown.key === wanted ? [] : [shown];

	return (
		<>
			{[...layers, { key: wanted, props }].map(({ key, props: of }) => (
				<Layer
					{...of}
					isBehind={key === wanted && layers.length > 0}
					key={key}
					onSettled={() => {
						if (key === wanted) {
							setShown({ key, props });
						}
					}}
				/>
			))}
			{props.isPressed === true ? null : <div className={styles["cover"]} />}
		</>
	);
}

async function drawing({ load, style, isOther = false }: FrameProps): Promise<Drawing | undefined> {
	const loaded = await load();

	return typeof loaded === "string"
		? { html: loaded, ...dressFor(style, loaded, schemeOf(style, isOther), await loadKit()) }
		: loaded;
}

function Layer({
	isBehind,
	onSettled,
	...props
}: FrameProps & { readonly isBehind: boolean; readonly onSettled: () => void }): ReactNode {
	const { title, values = NO_VALUES, isPressed = false, canPrint = false, parts, ref } = props;
	const { onBoxes, onDrawn, onHeight, onPoint, onGo, onKey } = props;
	const frame = useRef<HTMLIFrameElement>(null);
	const asked = useRef(new Map<number, (found: FoundPart | null) => void>());
	const stills = useRef<((html: string) => void)[]>([]);
	const prints = useRef<(() => void)[]>([]);
	const faults = useRef<readonly string[]>([]);
	const [isDrawn, setDrawn] = useState(false);
	const [isFailed, setFailed] = useState(false);

	const say = useCallback((message: ToFrame): void => {
		frame.current?.contentWindow?.postMessage(message, "*");
	}, []);

	useImperativeHandle(isBehind ? undefined : ref, () => ({
		at: async (x, y) =>
			new Promise((found) => {
				if (!isDrawn) {
					found(null);

					return;
				}

				const id = Math.max(0, ...asked.current.keys()) + 1;
				asked.current.set(id, found);
				say({ kind: "at", id, x, y });
			}),
		still: async () =>
			new Promise((told) => {
				stills.current.push(told);
				say({ kind: "still" });
			}),
		print: async () =>
			new Promise((printed) => {
				prints.current.push(printed);
				say({ kind: "print" });
			}),
	}));

	const onSaid = useEffectEvent((message: FromFrame): void => {
		switch (message.kind) {
			case "ready": {
				void drawing(props)
					.catch(() => undefined)
					.then((drawn) => {
						if (drawn === undefined) {
							setFailed(true);
							onSettled();
						} else {
							faults.current = drawn.faults;
							say({ kind: "draw", html: drawn.html, head: drawn.css, scheme: drawn.scheme, values });
						}
					});

				break;
			}

			case "drawn": {
				setDrawn(true);
				onSettled();
				onDrawn?.({ height: message.height, faults: [...faults.current, ...message.faults].slice(0, 20) });

				break;
			}

			case "height": {
				onHeight?.(message.height);

				break;
			}

			case "point": {
				onPoint?.(message.found);

				break;
			}

			case "at": {
				asked.current.get(message.id)?.(message.found);
				asked.current.delete(message.id);

				break;
			}

			case "still": {
				stills.current.shift()?.(message.html);

				break;
			}

			case "printed": {
				prints.current.shift()?.();

				break;
			}

			case "found": {
				onBoxes?.(message.boxes);

				break;
			}

			case "go": {
				onGo?.(message.to, message.values);

				break;
			}

			case "key": {
				onKey?.(message.key);
			}
		}
	});

	useEffect(() => {
		const listen = ({ source, data }: MessageEvent<FromFrame & { readonly channel?: unknown }>) => {
			// The frame has no origin of its own; its window is what tells it from others.
			if (source === frame.current?.contentWindow && isObject(data) && data.channel === CHANNEL) {
				onSaid(data);
			}
		};

		window.addEventListener("message", listen);

		return () => {
			window.removeEventListener("message", listen);
		};
	}, []);

	const sought = JSON.stringify(parts ?? []);

	useEffect(() => {
		if (isDrawn && sought !== "[]") {
			say({ kind: "find", parts: JSON.parse(sought) as Part[] });
		}
	}, [isDrawn, sought, say]);

	return (
		<>
			<iframe
				className={styles["frame"]}
				data-drawn={isDrawn}
				data-pressed={isPressed || undefined}
				hidden={isFailed}
				ref={frame}
				sandbox={canPrint ? "allow-scripts allow-modals" : "allow-scripts"}
				src={FRAME}
				style={isBehind ? { visibility: "hidden" } : undefined}
				tabIndex={isPressed ? undefined : -1}
				title={title}
			/>
			{isFailed ? <Broken /> : null}
		</>
	);
}

function Broken(): ReactNode {
	const { t } = useMessages(messages);

	return <p className={styles["broken"]}>{t("cantDraw")}</p>;
}

function isObject(value: unknown): value is object {
	return typeof value === "object" && value !== null;
}
