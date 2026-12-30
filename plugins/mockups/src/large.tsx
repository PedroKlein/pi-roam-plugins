// The large view: the canvas over the whole page, with the session's own conversation beside it.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { plugin, type RouteShape, useMessages, useNarrowViewport, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useMemo, useState } from "react";
import { LookPage, OtherScheme, useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { ArtifactRoom, Following, type KindWords, Large, type RoomProps, Tabs, Window } from "../artifacts/web.tsx";
import { type MockupId, MockupKind, type Page } from "../contract.ts";
import { messages } from "../messages.ts";
import { mockupsPlugin } from "../plugin.ts";
import { BuiltPage } from "./built-page.tsx";
import { createCamera } from "./camera.ts";
import { Canvas, type Tool } from "./canvas.tsx";
import styles from "./large.module.css";
import { Player } from "./player.tsx";
import { type HeldMockup, MOCKUP_READ } from "./screen-frame.tsx";
import { Toolbar } from "./toolbar.tsx";

export const LargeView = plugin(mockupsPlugin.name).modalRoute("large");

/** Which mockup the large view shows, and where it is seen from. */
interface LargePiece {
	readonly workspace: WorkspaceId;
	readonly mockup: MockupId;
}

export const largeRoute: RouteShape<LargePiece> = {
	parse: ([workspace, mockup, ...inner]) =>
		workspace === undefined || mockup === undefined
			? undefined
			: { value: { workspace: workspace as WorkspaceId, mockup: mockup as MockupId }, inner },
	format: ({ workspace, mockup }) => [workspace, mockup],
};

export function openLarge(workspace: WorkspaceId, mockup: MockupId): void {
	openModalRoute(LargeView, largeRoute.format({ workspace, mockup }));
}

export function LargePage({ route, close }: ModalRouteProps<LargePiece>): ReactNode {
	const { workspace, mockup } = route.value;
	const hold = useThing(MockupKind, workspace, mockup, MOCKUP_READ);
	const look = useLook(workspace, mockup);

	return (
		<Window close={close}>
			{hold.kind === "ready" && look !== undefined ? (
				<Whole {...route.value} close={close} held={hold.held} style={look.data.style} />
			) : null}
		</Window>
	);
}

function Whole({
	held,
	style,
	workspace,
	mockup,
	close,
}: LargePiece & { readonly held: HeldMockup; readonly style: Style; readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const isNarrow = useNarrowViewport();
	const [camera] = useState(createCamera);
	const [chosen, setChosen] = useState<string>();
	const [tool, setTool] = useState<Tool>("comment");
	const [isBefore, setBefore] = useState(false);
	const [isNoting, setNoting] = useState(false);
	const [isPlaying, setPlaying] = useState(false);
	const [following, setFollowing] = useState<string>();
	const [isOther, setOther] = useState(false);
	const { name, pages, screens, round } = held.data;
	const page = pages.find(({ id }) => id === chosen) ?? pages[0];
	const shown = shownOf(held, style, chosen);

	const isRedrawn =
		shown === "canvas" && screens.some((each) => each.page === page?.id && each.round === round && round > 1);

	return (
		<MockupRoom
			held={held}
			mockup={mockup}
			onShow={(id) => {
				setFollowing(undefined);
				setBefore(false);
				setChosen(pageOf(held, id));
			}}
			workspace={workspace}
		>
			{(room): ReactNode => {
				const { people } = room;
				const followed = people.here.find(({ by }) => by.key === following)?.by;

				return (
					<>
						<Large
							actions={
								<>
									{isRedrawn ? (
										<Button
											aria-pressed={isBefore}
											className={styles["toggle"]}
											hierarchy="secondary"
											onClick={() => {
												setBefore(!isBefore);
											}}
										>
											{t("showBefore")}
										</Button>
									) : null}
									{shown === "built" ? null : (
										<OtherScheme isOther={isOther} onChange={setOther} style={style} />
									)}
								</>
							}
							close={close}
							name={name}
							nav={
								<PageTabs
									held={held}
									onChoose={(id) => {
										setFollowing(undefined);
										setChosen(id);
									}}
									page={page}
									shown={shown}
									style={style}
								/>
							}
							onFollow={setFollowing}
							onResize={camera.hold}
						>
							{shown === "system" ? (
								<LookPage artifact={mockup} isOther={isOther} workspace={workspace} />
							) : null}
							{shown === "built" ? <BuiltPage held={held} style={style} /> : null}
							<div className={styles["stage"]} hidden={shown !== "canvas"}>
								<Canvas
									camera={camera}
									following={followed?.key}
									held={held}
									isBefore={isBefore && isRedrawn}
									isNoting={isNoting}
									isOther={isOther}
									isSmall={isNarrow}
									key={page?.id}
									onFollowed={setChosen}
									onMoved={() => {
										setFollowing(undefined);
									}}
									onNoted={() => {
										setNoting(false);
									}}
									page={page}
									room={room}
									style={style}
									tool={tool}
								/>
								{followed === undefined ? null : (
									<Following text={t("following", followed.name)} who={followed}>
										<button
											onClick={() => {
												setFollowing(undefined);
											}}
											type="button"
										>
											{t("stop")}
										</button>
									</Following>
								)}
								<Toolbar
									camera={camera}
									canJoin={held.can.join !== undefined}
									onFit={() => {
										setFollowing(undefined);
										camera.showAll();
									}}
									onNote={() => {
										setNoting(true);
									}}
									onPlay={() => {
										setPlaying(true);
									}}
									onTool={setTool}
									tool={tool}
								/>
							</div>
						</Large>
						{isPlaying && page !== undefined ? (
							<Player
								held={held}
								isOther={isOther}
								me={people.me}
								onStop={() => {
									setPlaying(false);
								}}
								page={page}
								style={style}
							/>
						) : null}
					</>
				);
			}}
		</MockupRoom>
	);
}

/** A mockup's room, in its own words. */
export function MockupRoom({
	held,
	mockup,
	...room
}: Pick<RoomProps, "workspace" | "onShow" | "children"> & {
	readonly held: HeldMockup;
	readonly mockup: MockupId;
}): ReactNode {
	const { t } = useMessages(messages);
	const { screens, notes, picks } = held.data;

	const words: KindWords = {
		piece: (id) => {
			const screen = screens.find((each) => each.id === id);

			return screen?.option ?? screen?.title ?? "";
		},
		whole: t("wholeScreen"),
		noComments: t("noComments"),
		nothingOpen: t("nothingOpen"),
		partGone: t("partGone"),
		back: t("back"),
	};

	const acts = useMemo(() => [...notes, ...picks], [notes, picks]);

	return <ArtifactRoom {...room} acts={acts} artifact={mockup} kind={MockupKind.name} words={words} />;
}

export function pageOf({ data: { screens } }: HeldMockup, screen: string): string | undefined {
	return screens.find(({ id }) => id === screen)?.page;
}

/** What of a mockup shows: a page of screens, how the build compares, or the design system. */
export type Shown = "canvas" | "built" | "system";

const BUILT = "built";
const SYSTEM = "system";

/** What the tab `chosen` shows; the canvas where there is nothing else to. */
export function shownOf({ data: { checks } }: HeldMockup, { look }: Style, chosen: string | undefined): Shown {
	if (chosen === BUILT && checks.length > 0) {
		return "built";
	}

	return chosen === SYSTEM && look !== null ? "system" : "canvas";
}

/** The pages by name, then what was built and the design system; nothing while there is only one of all these. */
export function PageTabs({
	held,
	style,
	page,
	shown,
	onChoose,
}: {
	readonly held: HeldMockup;
	readonly style: Style;
	readonly page: Page | undefined;
	readonly shown: Shown;
	readonly onChoose: (page: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { pages, checks } = held.data;
	const only = pages.length === 1 ? pages[0] : undefined;

	const tabs = [
		...pages.map(({ id, title }) => ({
			id,
			title: only?.title === "Page 1" ? t("screensTab") : title,
			isHere: shown === "canvas" && id === page?.id,
		})),
		...(checks.length === 0 ? [] : [{ id: BUILT, title: t("builtTab"), isHere: shown === "built" }]),
		...(style.look === null
			? []
			: [{ id: SYSTEM, title: t("systemTab"), isHere: shown === "system", isApart: true }]),
	];

	return <Tabs label={t("pages")} onChoose={onChoose} shown={tabs.find(({ isHere }) => isHere)?.id} tabs={tabs} />;
}
