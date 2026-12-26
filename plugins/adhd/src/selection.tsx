// "Ask on the side" below a passage a person selects in the main chat.
import { Button } from "@earendil-works/elanor-react";
import { ChatBubbleIcon, Popover, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./side.module.css";

const VIEW = "[data-attach-drop]";
const SAID = "[data-transcript-answer] [data-transcript-markdown], [data-transcript-user]";

interface Picked {
	readonly passage: string;
	readonly anchor: { readonly getBoundingClientRect: () => DOMRect };
}

/** The button below a passage selected in the chat view that holds `from`. */
export function AskOnSelection(props: {
	readonly from: Element | null;
	readonly onAsk: (passage: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const [picked, setPicked] = useState<Picked>();
	const view = props.from?.closest(VIEW) ?? null;

	const onPick = useEffectEvent((next: Picked) => {
		// After the click that ends the drag, which an open popover takes as one outside it.
		setTimeout(() => {
			setPicked(next);
			popup.onOpenChange(true);
		});
	});

	useEffect(() => {
		if (view === null) {
			return undefined;
		}

		let began = false;

		const down = ({ target }: PointerEvent) => {
			began = target instanceof Node && view.contains(target);
		};

		const up = () => {
			const found = began ? pickedIn(view) : undefined;

			if (found !== undefined) {
				onPick(found);
			}
		};

		document.addEventListener("pointerdown", down, true);
		document.addEventListener("pointerup", up, true);

		return () => {
			document.removeEventListener("pointerdown", down, true);
			document.removeEventListener("pointerup", up, true);
		};
	}, [view]);

	return picked === undefined ? null : (
		<Popover.Root popup={popup}>
			<Popover.Portal>
				<Popover.Positioner align="start" anchor={picked.anchor} side="bottom" sideOffset={6}>
					<Popover.Popup
						aria-label={t("askOnTheSide")}
						className={styles["bar"]}
						finalFocus={false}
						initialFocus={false}
					>
						<Button
							data-side-ask=""
							density="compact"
							hierarchy="tertiary"
							iconStart={<ChatBubbleIcon />}
							onClick={() => {
								popup.onOpenChange(false);
								props.onAsk(picked.passage);
							}}
						>
							{t("askOnTheSide")}
						</Button>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** The words selected inside one message of `view`, if the selection lies in one. */
function pickedIn(view: Element): Picked | undefined {
	const selection = document.getSelection();

	if (selection?.rangeCount !== 1 || selection.isCollapsed) {
		return undefined;
	}

	const range = selection.getRangeAt(0);
	const { commonAncestorContainer: within } = range;
	const said = (within instanceof Element ? within : within.parentElement)?.closest(SAID) ?? null;
	const passage = selection.toString().trim();

	if (said === null || !view.contains(said) || passage === "") {
		return undefined;
	}

	const rect = range.getBoundingClientRect();

	return { passage, anchor: { getBoundingClientRect: () => rect } };
}
