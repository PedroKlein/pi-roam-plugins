// The small view: a mockup in a tab beside the chat, with the options' picks below them.
import { Button } from "@earendil-works/elanor-react";
import type { ThingViewProps } from "@earendil-works/pi-roam/v1/web";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { LookPage, useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { Small } from "../artifacts/web.tsx";
import type { MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { BuiltPage } from "./built-page.tsx";
import { createCamera } from "./camera.ts";
import { Canvas } from "./canvas.tsx";
import { CommentIcon, PlayIcon } from "./icons.tsx";
import { MockupRoom, openLarge, PageTabs, pageOf, shownOf } from "./large.tsx";
import { Player } from "./player.tsx";
import type { MOCKUP_READ } from "./screen-frame.tsx";
import styles from "./small.module.css";

type Props = ThingViewProps<typeof MockupKind, typeof MOCKUP_READ>;

export function SmallView(props: Props): ReactNode {
	const look = useLook(props.workspace, props.thing);

	return look === undefined ? null : <Shown {...props} style={look.data.style} />;
}

function Shown({ held, workspace, thing, style }: Props & { readonly style: Style }): ReactNode {
	const { t } = useMessages(messages);
	const [camera] = useState(createCamera);
	const [chosen, setChosen] = useState<string>();
	const [isCommenting, setCommenting] = useState(false);
	const [isPlaying, setPlaying] = useState(false);
	const { name, pages } = held.data;
	const page = pages.find(({ id }) => id === chosen) ?? pages[0];
	const shown = shownOf(held, style, chosen);

	return (
		<MockupRoom
			held={held}
			mockup={thing}
			onShow={(id) => {
				setChosen(pageOf(held, id));
			}}
			workspace={workspace}
		>
			{(room): ReactNode => (
				<>
					<Small
						actions={
							<>
								{held.can.join === undefined ? null : (
									<Button
										aria-label={t("comment")}
										aria-pressed={isCommenting}
										className={styles["toggle"]}
										hierarchy="secondary"
										iconStart={<CommentIcon />}
										onClick={() => {
											setCommenting(!isCommenting);
										}}
									>
										<span className={styles["word"]}>{t("comment")}</span>
									</Button>
								)}
								<Button
									aria-label={t("play")}
									hierarchy="secondary"
									iconStart={<PlayIcon />}
									onClick={() => {
										setPlaying(true);
									}}
								>
									<span className={styles["word"]}>{t("play")}</span>
								</Button>
							</>
						}
						name={name}
						nav={<PageTabs held={held} onChoose={setChosen} page={page} shown={shown} style={style} />}
						onLarge={() => {
							openLarge(workspace, thing);
						}}
					>
						{shown === "system" ? <LookPage artifact={thing} workspace={workspace} /> : null}
						{shown === "built" ? <BuiltPage held={held} style={style} /> : null}
						<div className={styles["stage"]} hidden={shown !== "canvas"}>
							<Canvas
								camera={camera}
								held={held}
								isBefore={false}
								isNoting={false}
								isSmall
								key={page?.id}
								onNoted={() => undefined}
								page={page}
								room={room}
								style={style}
								tool={isCommenting ? "comment" : "move"}
							/>
						</div>
					</Small>
					{isPlaying && page !== undefined ? (
						<Player
							held={held}
							me={room.people.me}
							onStop={() => {
								setPlaying(false);
							}}
							page={page}
							style={style}
						/>
					) : null}
				</>
			)}
		</MockupRoom>
	);
}
