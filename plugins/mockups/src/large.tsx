// The large view: the canvas over the whole page, with the session's own conversation beside it.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import { sessionOf, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	CloseIcon,
	plugin,
	type RouteShape,
	useHeld,
	useLinks,
	useMessages,
	useNarrowViewport,
	useThing,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useRef, useState } from "react";
import { type MockupId, MockupKind, type Page, ViewerRemote } from "../contract.ts";
import { messages } from "../messages.ts";
import { mockupsPlugin } from "../plugin.ts";
import { openBeside } from "./beside.ts";
import { createCamera } from "./camera.ts";
import { Canvas, type Tool } from "./canvas.tsx";
import { Chat } from "./chat.tsx";
import styles from "./large.module.css";
import { usePeople, WhoIsHere } from "./people.tsx";
import { Player } from "./player.tsx";
import { type HeldMockup, MOCKUP_READ } from "./screen-frame.tsx";
import { Toolbar } from "./toolbar.tsx";

const INFO = ["info"] as const;
const NOTHING = [] as const;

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

export function LargePage({ route, close }: ModalRouteProps<LargePiece>): ReactNode {
	const { workspace, mockup } = route.value;
	const hold = useThing(MockupKind, workspace, mockup, MOCKUP_READ);
	const { ref } = useOverlayCommandScope();
	const popup = useRef<HTMLDivElement>(null);

	return (
		<Modal.Root
			onOpenChange={(isOpen) => {
				if (!isOpen) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport className={styles["viewport"]}>
					<Modal.Popup className={styles["popup"]} data-large="" initialFocus={popup} ref={ref}>
						<div className={styles["first"]} ref={popup} tabIndex={-1} />
						{hold.kind === "ready" ? (
							<Whole close={close} held={hold.held} mockup={mockup} workspace={workspace} />
						) : null}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function Whole({
	held,
	workspace,
	mockup,
	close,
}: LargePiece & {
	readonly held: HeldMockup;
	readonly close: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const isNarrow = useNarrowViewport();
	const links = useLinks();
	const place = useWorkspace(workspace, INFO);
	const people = usePeople(held);
	const tab = useHere({ workspace, mockup }, held);
	const [camera] = useState(createCamera);
	const [chosen, setChosen] = useState<string>();
	const [tool, setTool] = useState<Tool>("comment");
	const [isBefore, setBefore] = useState(false);
	const [isNoting, setNoting] = useState(false);
	const [isPlaying, setPlaying] = useState(false);
	const [following, setFollowing] = useState<string>();
	const { name, pages, screens, round } = held.data;
	const page = pages.find(({ id }) => id === chosen) ?? pages[0];
	const followed = people.here.find(({ by }) => by.key === following)?.by;
	const isRedrawn = screens.some((each) => each.page === page?.id && each.round === round && round > 1);

	const session =
		place.kind === "ready" && place.held.data.info.kind === SessionWorkspace.name ? sessionOf(workspace) : undefined;

	const hasChat = session !== undefined && !isNarrow;

	return (
		<>
			<div className={styles["main"]}>
				<header className={styles["head"]}>
					<Modal.Title className={styles["title"]}>{name}</Modal.Title>
					<PageTabs
						onChoose={(id) => {
							setFollowing(undefined);
							setChosen(id);
						}}
						page={page}
						pages={pages}
					/>
					<span className={styles["space"]} />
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
					<WhoIsHere onFollow={setFollowing} people={people} />
					{hasChat ? (
						<button
							className={styles["small"]}
							onClick={() => {
								close();

								if (!openBeside(workspace, mockup)) {
									links.open({ kind: "thing", workspace, thing: mockup });
								}
							}}
							type="button"
						>
							{t("makeSmall")}
						</button>
					) : (
						<Close />
					)}
				</header>
				<div className={styles["stage"]}>
					<Canvas
						camera={camera}
						following={followed?.key}
						held={held}
						isBefore={isBefore && isRedrawn}
						isNoting={isNoting}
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
						people={people}
						tab={tab}
						tool={tool}
					/>
					{followed === undefined ? null : (
						<div className={styles["frame"]} style={{ borderColor: people.colorOf(followed) }} />
					)}
					{followed === undefined ? null : (
						<div className={styles["following"]} style={{ background: people.colorOf(followed) }}>
							{t("following", followed.name)}
							<button
								onClick={() => {
									setFollowing(undefined);
								}}
								type="button"
							>
								{t("stop")}
							</button>
						</div>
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
			</div>
			{hasChat ? (
				<Chat session={session} title={place.kind === "ready" ? place.held.data.info.name : ""}>
					<Close />
				</Chat>
			) : null}
			{isPlaying && page !== undefined ? (
				<Player
					held={held}
					onStop={() => {
						setPlaying(false);
					}}
					page={page}
				/>
			) : null}
		</>
	);
}

function Close(): ReactNode {
	const { t } = useMessages(messages);

	return (
		<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
			<CloseIcon />
		</Modal.Close>
	);
}

/** Says that this tab has the mockup open, for as long as it shows; its id. */
export function useHere({ workspace, mockup }: LargePiece, { can }: HeldMockup): string {
	const [tab] = useState<string>(uuidv7);
	const mayJoin = can.join === undefined ? "look" : "join";
	const may = can.edit === undefined ? mayJoin : "all";
	useHeld(ViewerRemote, { workspace, mockup, tab, can: may }, NOTHING);

	return tab;
}

/** The pages by name; nothing while there is only one. */
export function PageTabs({
	pages,
	page,
	onChoose,
}: {
	readonly pages: readonly Page[];
	readonly page: Page | undefined;
	readonly onChoose: (page: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return pages.length < 2 ? null : (
		<nav aria-label={t("pages")} className={styles["pages"]}>
			{pages.map(({ id, title }) => (
				<button
					aria-current={id === page?.id ? "page" : undefined}
					key={id}
					onClick={() => {
						onChoose(id);
					}}
					type="button"
				>
					{title}
				</button>
			))}
		</nav>
	);
}
