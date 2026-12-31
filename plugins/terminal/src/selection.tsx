// "Add to message" and "Copy" below the lines a person selects in a terminal.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { Popover, ReplyIcon, useAction, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { chatOf } from "./beside.ts";
import { CopyIcon } from "./icons.tsx";
import styles from "./terminal.module.css";
import { useWords } from "./words.ts";

const SCREEN = "[data-terminal-screen]";

interface Picked {
	readonly text: string;
	readonly anchor: { readonly getBoundingClientRect: () => DOMRect };
}

interface TerminalSelectionProps {
	readonly session: SessionId;
	readonly name: string;
	readonly onSaid: (() => void) | undefined;
	readonly children: ReactNode;
}

export function TerminalSelection({ session, name, onSaid, children }: TerminalSelectionProps): ReactNode {
	const t = useWords();
	const popup = usePopup();
	const copying = useAction();
	const inside = useRef<HTMLDivElement>(null);
	const [picked, setPicked] = useState<Picked>();
	const { onOpenChange } = popup;

	useEffect(() => {
		let began = false;

		const down = ({ target }: PointerEvent) => {
			began =
				target instanceof Element && target.closest(SCREEN) !== null && inside.current?.contains(target) === true;
		};

		const up = () => {
			const found = began ? pickedNow() : undefined;

			if (found !== undefined) {
				// After the click that ends the drag, which an open popover takes as one outside it.
				setTimeout(() => {
					setPicked(found);
					onOpenChange(true);
				});
			}
		};

		document.addEventListener("pointerdown", down, true);
		document.addEventListener("pointerup", up, true);

		return () => {
			document.removeEventListener("pointerdown", down, true);
			document.removeEventListener("pointerup", up, true);
		};
	}, [onOpenChange]);

	return (
		<div className={styles["screen"]} ref={inside}>
			{children}
			{picked === undefined ? null : (
				<Popover.Root popup={popup}>
					<Popover.Portal>
						<Popover.Positioner align="start" anchor={picked.anchor} side="bottom" sideOffset={8}>
							<Popover.Popup aria-label={t("addToMessage")} finalFocus={false} initialFocus={false}>
								<div className={styles["picked"]}>
									<Button
										data-terminal-say=""
										density="compact"
										hierarchy="tertiary"
										iconStart={<ReplyIcon />}
										onClick={() => {
											onOpenChange(false);
											onSaid?.();
											chatOf(session).say?.({ from: name, text: picked.text });
										}}
									>
										{t("addToMessage")}
									</Button>
									<Button
										density="compact"
										hierarchy="tertiary"
										iconStart={<CopyIcon />}
										onClick={() => {
											onOpenChange(false);
											void copying.run(async () => navigator.clipboard.writeText(picked.text));
										}}
									>
										{t("copy")}
									</Button>
								</div>
							</Popover.Popup>
						</Popover.Positioner>
					</Popover.Portal>
				</Popover.Root>
			)}
		</div>
	);
}

function pickedNow(): Picked | undefined {
	const selection = document.getSelection();

	if (selection?.rangeCount !== 1 || selection.isCollapsed) {
		return undefined;
	}

	const text = selection
		.toString()
		.split("\n")
		.map((line) => line.trimEnd())
		.join("\n")
		.replace(/^\n+|\n+$/g, "");

	const rect = selection.getRangeAt(0).getBoundingClientRect();

	return text === "" ? undefined : { text, anchor: { getBoundingClientRect: () => rect } };
}
