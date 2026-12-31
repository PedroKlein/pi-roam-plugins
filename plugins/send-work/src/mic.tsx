// The microphone in a message box: press it to talk, and again to stop.

import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { MicIcon } from "./icons.tsx";
import { type Dictation, useDictation } from "./mac-here.ts";
import styles from "./mic.module.css";

const BARS = 16;

export function ComposerMic({ insert, focus }: ComposerButtonProps): ReactNode {
	const dictation = useDictation(insert);

	return dictation === undefined ? null : <Mic dictation={dictation} onStop={focus} />;
}

export function Mic({
	dictation: { isOn, levels, error, toggle },
	onStop,
}: {
	readonly dictation: Dictation;
	readonly onStop?: () => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<span className={styles["mic"]}>
			<ErrorLine text={error} />
			{isOn ? <Wave levels={levels} /> : null}
			<button
				aria-label={t(isOn ? "stopTalking" : "talk")}
				aria-pressed={isOn}
				data-mic=""
				onClick={() => {
					toggle();

					if (isOn) {
						onStop?.();
					}
				}}
				title={t(isOn ? "stopTalking" : "talk")}
				type="button"
			>
				<MicIcon />
			</button>
		</span>
	);
}

function Wave({ levels }: { readonly levels: readonly number[] }): ReactNode {
	const bars = [...Array.from({ length: BARS }, () => 0), ...levels].slice(-BARS);

	return (
		<svg aria-hidden="true" className={styles["wave"]} viewBox={`0 0 ${String(BARS * 6)} 30`}>
			{bars.map((level, at) => {
				const height = 5 + level / 4;

				// biome-ignore lint/suspicious/noArrayIndexKey: a bar is its place in the row
				return <rect height={height} key={at} rx="1.5" width="3" x={at * 6} y={15 - height / 2} />;
			})}
		</svg>
	);
}
