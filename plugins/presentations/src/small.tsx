// The small view: a deck in a tab beside the chat.
import { Button } from "@earendil-works/elanor-react";
import { type ThingViewProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { LookPage, useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { Small } from "../artifacts/web.tsx";
import type { DeckKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { Compact } from "./compact.tsx";
import { placeIn } from "./deck.ts";
import { PlayIcon } from "./icons.tsx";
import { DeckRoom, DeckTabs, openLarge } from "./large.tsx";
import type { DECK_READ } from "./slide-frame.tsx";

type Props = ThingViewProps<typeof DeckKind, typeof DECK_READ>;

export function SmallView(props: Props): ReactNode {
	const look = useLook(props.workspace, props.thing);

	return look === undefined ? null : <Shown {...props} style={look.data.style} />;
}

function Shown({ held, workspace, thing, style }: Props & { readonly style: Style }): ReactNode {
	const { t } = useMessages(messages);
	const [chosen, setChosen] = useState<string>();
	const [tab, setTab] = useState<"slides" | "system">("slides");
	const { name, slides, presenting } = held.data;
	const at = placeIn(slides, chosen, setChosen);
	const shown = style.look === null ? "slides" : tab;

	return (
		<DeckRoom
			at={at}
			deck={thing}
			onShow={(id) => {
				setTab("slides");
				setChosen(id);
			}}
			workspace={workspace}
		>
			{(room): ReactNode => (
				<Small
					actions={
						slides.length === 0 || presenting !== null || held.can.join === undefined ? null : (
							<Button
								hierarchy="secondary"
								iconStart={<PlayIcon />}
								onClick={() => {
									openLarge(workspace, thing, true);
								}}
							>
								{t("present")}
							</Button>
						)
					}
					name={name}
					nav={<DeckTabs onChoose={setTab} shown={shown} style={style} />}
					onLarge={() => {
						openLarge(workspace, thing);
					}}
				>
					{shown === "system" ? (
						<LookPage artifact={thing} workspace={workspace} />
					) : (
						<Compact at={at} held={held} room={room} style={style} />
					)}
				</Small>
			)}
		</DeckRoom>
	);
}
