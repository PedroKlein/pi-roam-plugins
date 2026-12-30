// The large view: the slides beside the one shown, what to say on it, and the session's own conversation.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { plugin, type RouteShape, useMessages, useNarrowViewport, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useCallback, useState } from "react";
import { LookPage, OtherScheme, useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { ArtifactRoom, Large, type RoomProps, Tabs, Window } from "../artifacts/web.tsx";
import { type DeckId, DeckKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { presentationsPlugin } from "../plugin.ts";
import { Compact } from "./compact.tsx";
import { type At, placeIn } from "./deck.ts";
import { PlayIcon } from "./icons.tsx";
import styles from "./large.module.css";
import { Presenter } from "./presenter.tsx";
import { Print } from "./print.tsx";
import { DECK_READ, type HeldDeck } from "./slide-frame.tsx";
import { Stage } from "./stage.tsx";
import { Watch } from "./watch.tsx";

export const LargeView = plugin(presentationsPlugin.name).modalRoute("large");

const PRESENT = "present";

/** Which deck the large view shows, where it is seen from, and whether one opens it to present. */
interface LargeDeck {
	readonly workspace: WorkspaceId;
	readonly deck: DeckId;
	readonly isPresenting: boolean;
}

export const largeRoute: RouteShape<LargeDeck> = {
	parse: ([workspace, deck, as, ...inner]) =>
		workspace === undefined || deck === undefined
			? undefined
			: {
					value: { workspace: workspace as WorkspaceId, deck: deck as DeckId, isPresenting: as === PRESENT },
					inner,
				},
	format: ({ workspace, deck, isPresenting }) => [workspace, deck, ...(isPresenting ? [PRESENT] : [])],
};

export function openLarge(workspace: WorkspaceId, deck: DeckId, isPresenting = false): void {
	openModalRoute(LargeView, largeRoute.format({ workspace, deck, isPresenting }));
}

export function LargePage({ route, close }: ModalRouteProps<LargeDeck>): ReactNode {
	const { workspace, deck } = route.value;
	const hold = useThing(DeckKind, workspace, deck, DECK_READ);
	const look = useLook(workspace, deck);

	return (
		<Window close={close}>
			{hold.kind === "ready" && look !== undefined ? (
				<Whole {...route.value} close={close} held={hold.held} style={look.data.style} />
			) : null}
		</Window>
	);
}

type Shown = "slides" | "system";

function Whole({
	held,
	style,
	workspace,
	deck,
	isPresenting: isFirstPresenting,
	close,
}: LargeDeck & { readonly held: HeldDeck; readonly style: Style; readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const isNarrow = useNarrowViewport();
	const [chosen, setChosen] = useState<string>();
	const [tab, setTab] = useState<Shown>("slides");
	const [isOther, setOther] = useState(false);
	const [isPresenting, setPresenting] = useState(isFirstPresenting && held.can.join !== undefined);
	const [isAlone, setAlone] = useState(false);
	const [hasLeft, setLeft] = useState(false);
	const [isPrinting, setPrinting] = useState(false);
	const [following, setFollowing] = useState<string>();
	const { name, slides, presenting } = held.data;
	const at = placeIn(slides, chosen, setChosen);
	const shown = style.look === null || isNarrow ? "slides" : tab;
	const isWatching = !isPresenting && (isAlone || (presenting !== null && !hasLeft));

	if (presenting === null && hasLeft) {
		setLeft(false);
	}

	const donePrinting = useCallback(() => {
		setPrinting(false);
	}, []);

	return (
		<DeckRoom
			at={at}
			deck={deck}
			onShow={(id) => {
				setTab("slides");
				setChosen(id);
			}}
			workspace={workspace}
		>
			{(room): ReactNode => (
				<>
					<Large
						actions={
							<>
								{isNarrow ? null : <OtherScheme isOther={isOther} onChange={setOther} style={style} />}
								{slides.length === 0 || isNarrow ? null : (
									<button
										className={styles["link"]}
										disabled={isPrinting}
										onClick={() => {
											setPrinting(true);
										}}
										type="button"
									>
										{t(isPrinting ? "pdfWaiting" : "pdf")}
									</button>
								)}
								<Show
									held={held}
									isEmpty={slides.length === 0}
									onPresent={() => {
										setPresenting(true);
									}}
									onWatch={() => {
										setLeft(false);
									}}
								/>
							</>
						}
						close={close}
						name={name}
						nav={isNarrow ? null : <DeckTabs onChoose={setTab} shown={shown} style={style} />}
						onFollow={setFollowing}
					>
						{shown === "system" ? <LookPage artifact={deck} isOther={isOther} workspace={workspace} /> : null}
						<div className={styles["body"]} hidden={shown !== "slides"}>
							{isNarrow ? (
								<Compact at={at} held={held} isOther={isOther} room={room} style={style} />
							) : (
								<Stage
									at={at}
									following={following}
									held={held}
									isOther={isOther}
									isOn={!isPresenting && !isWatching && shown === "slides"}
									onAlone={() => {
										setAlone(true);
									}}
									onStopFollowing={() => {
										setFollowing(undefined);
									}}
									room={room}
									style={style}
								/>
							)}
						</div>
					</Large>
					{isPresenting ? (
						<Presenter
							{...{ held, workspace, deck, style, isOther, at }}
							onStop={() => {
								setPresenting(false);
							}}
							people={room.people}
						/>
					) : null}
					{isWatching ? (
						<Watch
							{...{ held, style, isOther, room, at }}
							onLeave={() => {
								setAlone(false);
								setLeft(true);
							}}
						/>
					) : null}
					{isPrinting ? <Print held={held} isOther={isOther} onDone={donePrinting} style={style} /> : null}
				</>
			)}
		</DeckRoom>
	);
}

/** Present, or watch who does. */
function Show({
	held: {
		can,
		data: { presenting },
	},
	isEmpty,
	onPresent,
	onWatch,
}: {
	readonly held: HeldDeck;
	readonly isEmpty: boolean;
	readonly onPresent: () => void;
	readonly onWatch: () => void;
}): ReactNode {
	const { t } = useMessages(messages);

	if (presenting !== null) {
		return (
			<>
				<span className={styles["who"]}>{t("isPresenting", presenting.by.name)}</span>
				<Button hierarchy="primary" onClick={onWatch}>
					{t("watch")}
				</Button>
			</>
		);
	}

	return can.join === undefined || isEmpty ? null : (
		<Button hierarchy="primary" iconStart={<PlayIcon />} onClick={onPresent}>
			{t("present")}
		</Button>
	);
}

/** A deck's room, in its own words. */
export function DeckRoom({
	at: { slides },
	deck,
	...room
}: Pick<RoomProps, "workspace" | "onShow" | "children"> & { readonly at: At; readonly deck: DeckId }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<ArtifactRoom
			{...room}
			artifact={deck}
			kind={DeckKind.name}
			words={{
				piece: (id) => t("onSlide", slides.findIndex((each) => each.id === id) + 1),
				whole: t("wholeSlide"),
				noComments: t("noComments"),
				nothingOpen: t("nothingOpen"),
				partGone: t("partGone"),
				back: t("back"),
			}}
		/>
	);
}

/** The slides and the look they have; nothing where there is only the slides. */
export function DeckTabs({
	style,
	shown,
	onChoose,
}: {
	readonly style: Style;
	readonly shown: Shown;
	readonly onChoose: (shown: Shown) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	const tabs = [
		{ id: "slides", title: t("slidesTab") },
		...(style.look === null ? [] : [{ id: "system", title: t("systemTab") }]),
	];

	return (
		<Tabs
			label={t("pages")}
			onChoose={(id) => {
				onChoose(id === "system" ? "system" : "slides");
			}}
			shown={shown}
			tabs={tabs}
		/>
	);
}
