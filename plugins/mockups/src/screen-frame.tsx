// A screen in its sandboxed frame. A new version loads behind the one shown and takes its place once it is drawn, so
// nothing blinks and the other screens don't load again.
import type { Held } from "@earendil-works/pi-roam/v1/web";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type ReactNode,
	type Ref,
	useCallback,
	useEffect,
	useEffectEvent,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import { FRAME, type MockupKind, type Part, type Screen, type Style } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./canvas.module.css";
import { type Drawn, drawnFrom, type Stage } from "./drawn.ts";
import { type Box, CHANNEL, type FoundPart, type FromFrame, type ToFrame, type Values } from "./frame-talk.ts";

/** What a mockup's page reads of it. */
export const MOCKUP_READ = [
	"name",
	"round",
	"pages",
	"screens",
	"notes",
	"comments",
	"picks",
	"busy",
	"here",
	"me",
	"style",
	"checks",
] as const;

/** A mockup as its page holds it. */
export type HeldMockup = Held<(typeof MockupKind)["contract"], typeof MOCKUP_READ>;

/** What a question about a mockup needs of it, away from its page. */
export const ASKED_READ = ["name", "screens", "notes", "comments", "picks", "here", "me", "style"] as const;
export type AskedMockup = Held<(typeof MockupKind)["contract"], typeof ASKED_READ>;

/** What the canvas asks a screen's frame. */
export interface FrameHandle {
	/** The part at a point of the screen, in its own pixels. */
	readonly at: (x: number, y: number) => Promise<FoundPart | null>;
}

const NO_VALUES: Values = {};
const keys = new WeakMap<Style, string>();

/** Tells looks apart: the same for the same values. */
function keyOf(style: Style): string {
	const kept = keys.get(style) ?? JSON.stringify(style);
	keys.set(style, kept);

	return kept;
}

interface FrameProps {
	readonly held: Held<(typeof MockupKind)["contract"], readonly ["name", "style"]>;
	readonly screen: Screen;
	readonly version: number;
	readonly stage: Stage;
	readonly title: string;
	/** Whether it shows dark where the look is light, or the other way round. */
	readonly isOther?: boolean;
	/** What its fields hold at first, by their names. */
	readonly values?: Values;
	/** Whether people press things in it. */
	readonly isPressed?: boolean;
	/** Parts whose places `onBoxes` tells, whenever the screen is drawn or they change. */
	readonly parts?: readonly Part[];
	readonly onBoxes?: (boxes: readonly (Box | null)[]) => void;
	readonly onGo?: (to: string, values: Values) => void;
	readonly onEscape?: () => void;
	readonly ref?: Ref<FrameHandle>;
}

export function ScreenFrame(props: FrameProps): ReactNode {
	const { held, screen, version, stage, isOther = false } = props;
	const look = screen.look === "plain" ? `${keyOf(held.data.style)} ${String(isOther)}` : stage;
	const wanted = [screen.id, version, screen.madeRound, look].join(" ");
	const [shown, setShown] = useState<{ readonly key: string; readonly props: FrameProps }>();
	const layers = shown === undefined || shown.key === wanted ? [] : [shown];

	return (
		<>
			{[...layers, { key: wanted, props }].map(({ key, props: of }) => (
				<Layer
					{...of}
					isBehind={key === wanted && layers.length > 0}
					key={key}
					onDrawn={() => {
						if (key === wanted) {
							setShown({ key, props });
						}
					}}
				/>
			))}
		</>
	);
}

function Layer({
	held,
	screen,
	version,
	stage,
	title,
	isOther = false,
	values = NO_VALUES,
	isPressed = false,
	parts,
	onBoxes,
	onGo,
	onEscape,
	onDrawn,
	isBehind,
	ref,
}: FrameProps & { readonly isBehind: boolean; readonly onDrawn: () => void }): ReactNode {
	const { name, style } = held.data;
	const frame = useRef<HTMLIFrameElement>(null);
	const asked = useRef(new Map<number, (found: FoundPart | null) => void>());
	const [isDrawn, setDrawn] = useState(false);
	const [isFailed, setFailed] = useState(false);
	const action = useAction(held);

	const say = useCallback((message: ToFrame): void => {
		frame.current?.contentWindow?.postMessage(message, "*");
	}, []);

	useImperativeHandle(ref, () => ({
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
	}));

	const draw = async (): Promise<Drawn | undefined> => {
		const read = held.can.read;

		if (read === undefined) {
			return undefined;
		}

		const source = await action.overlap(async (context) => read.source({ screen: screen.id, version }, context));

		return source.kind === "done"
			? drawnFrom(source.value.html, screen.look, { stage, title: name, style, isOther })
			: undefined;
	};

	const faults = useRef<readonly string[]>([]);

	const tellFaults = (found: readonly string[]): void => {
		const all = [...faults.current, ...found].slice(0, 20);
		const join = held.can.join;

		if (join !== undefined && all.length > 0 && screen.faults.length === 0 && version === screen.version) {
			void action.overlap(async (context) => join.faults({ screen: screen.id, version, faults: all }, context));
		}
	};

	const onSaid = useEffectEvent((message: FromFrame): void => {
		switch (message.kind) {
			case "ready": {
				void draw().then((drawn) => {
					if (drawn === undefined) {
						setFailed(true);
						onDrawn();
					} else {
						faults.current = drawn.faults;
						say({ kind: "draw", html: drawn.html, head: drawn.head, scheme: drawn.scheme, values });
					}
				});

				break;
			}

			case "drawn": {
				setDrawn(true);
				onDrawn();
				tellFaults(message.faults);

				break;
			}

			case "at": {
				asked.current.get(message.id)?.(message.found);
				asked.current.delete(message.id);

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

			case "escape": {
				onEscape?.();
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
				sandbox="allow-scripts"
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
