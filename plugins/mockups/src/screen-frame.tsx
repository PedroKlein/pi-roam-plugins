// A screen in its frame: a plain one with the mockup's look, one of Pi Roam's own parts on a page of Pi Roam's.
import { type Held, useAction } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { type Drawing, Frame, type FrameProps } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import type { MockupKind, Screen } from "../contract.ts";
import type { Stage } from "./drawn.ts";
import { drawnOnRoam } from "./roam-draw.tsx";

/** What a mockup's page reads of it. */
export const MOCKUP_READ = ["name", "round", "pages", "screens", "notes", "picks", "busy", "checks"] as const;

/** A mockup as its page holds it. */
export type HeldMockup = Held<(typeof MockupKind)["contract"], typeof MOCKUP_READ>;

type Passed = Omit<FrameProps, "version" | "load" | "onDrawn" | "onKey">;

export function ScreenFrame({
	held,
	screen,
	version,
	stage,
	onEscape,
	...frame
}: Passed & {
	readonly held: Held<(typeof MockupKind)["contract"], readonly ["name"]>;
	readonly screen: Screen;
	readonly version: number;
	readonly stage: Stage;
	readonly onEscape?: () => void;
	readonly style: Style;
}): ReactNode {
	const action = useAction(held);
	const { read, join } = held.can;
	const isPlain = screen.look === "plain";

	const load = async (): Promise<string | Drawing | undefined> => {
		if (read === undefined) {
			return undefined;
		}

		const source = await action.overlap(async (context) => read.source({ screen: screen.id, version }, context));

		if (source.kind !== "done") {
			return undefined;
		}

		const { html } = source.value;

		return isPlain ? html : drawnOnRoam(html, stage, held.data.name);
	};

	return (
		<Frame
			{...frame}
			load={load}
			onDrawn={({ faults }) => {
				if (join !== undefined && faults.length > 0 && screen.faults.length === 0 && version === screen.version) {
					void action.overlap(async (context) =>
						join.faults({ screen: screen.id, version, faults: [...faults] }, context),
					);
				}
			}}
			onKey={(key) => {
				if (key === "Escape") {
					onEscape?.();
				}
			}}
			version={[screen.id, version, screen.madeRound, isPlain ? "" : stage].join(" ")}
		/>
	);
}
