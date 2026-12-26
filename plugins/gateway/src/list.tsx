// What the page's two lists share: what they are given, and a provider's state as a mark.
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import type { ReactNode } from "react";
import type { Rest, Setup } from "../contract.ts";
import styles from "./page.module.css";
import type { Configure } from "./page.tsx";
import type { Open } from "./sheets.tsx";

export interface Names {
	readonly provider: (provider: ProviderId) => string;
	readonly model: (provider: ProviderId, model: ModelId) => string;
}

export interface ListProps {
	readonly setup: Setup;
	readonly rests: readonly Rest[];
	readonly now: number;
	readonly names: Names;
	readonly configure: Configure | undefined;
	readonly onOpen: (open: Open) => void;
}

export interface State {
	readonly tone: "live" | "resting" | "quiet";
	readonly text: string;
}

export function Mark({ state }: { readonly state: State }): ReactNode {
	return (
		<span className={styles["mark"]} data-tone={state.tone}>
			{state.text}
		</span>
	);
}
