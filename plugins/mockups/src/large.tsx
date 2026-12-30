// The large view: the canvas over the whole page, with the session's own conversation beside it.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import { type SessionId, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	CloseIcon,
	plugin,
	type RouteShape,
	useHeld,
	useLinks,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { type MockupId, MockupKind, type Page, type Style, ViewerRemote } from "../contract.ts";
import { messages } from "../messages.ts";
import { mockupsPlugin } from "../plugin.ts";
import { openBeside } from "./beside.ts";
import { BesideChat } from "./beside-chat.tsx";
import { BuiltPage } from "./built-page.tsx";
import { createCamera } from "./camera.ts";
import { Canvas, type Opened, type Tool } from "./canvas.tsx";
import { CommentsButton, CommentsPage } from "./comment-list.tsx";
import { hasOther, schemeOf } from "./dress.ts";
import styles from "./large.module.css";
import { usePeople, WhoIsHere } from "./people.tsx";
import { Player } from "./player.tsx";
import { type HeldMockup, MOCKUP_READ } from "./screen-frame.tsx";
import { InPlace, type Send } from "./sending.tsx";
import { Side } from "./side.tsx";
import { MockupSystem } from "./system-page.tsx";
import { Toolbar } from "./toolbar.tsx";

const NOTHING = [] as const;

/** The comment a mockup is to open at, for who comes from somewhere else. */
export const OpenAt = plugin(mockupsPlugin.name).pageSlot<{ readonly mockup: string; readonly comment: string } | null>(
	"open-at",
	{ initial: null },
);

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
							<InPlace mockup={mockup} workspace={workspace}>
								{(place) => (
									<Whole {...place} close={close} held={hold.held} mockup={mockup} workspace={workspace} />
								)}
							</InPlace>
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
	name: placeName,
	session,
	pi,
}: LargePiece & {
	readonly name: string;
	readonly session?: SessionId;
	readonly pi?: Send | undefined;
	readonly held: HeldMockup;
	readonly close: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const isNarrow = useNarrowViewport();
	const links = useLinks();
	const people = usePeople(held, workspace);
	const tab = useHere({ workspace, mockup }, held);
	const [camera] = useState(createCamera);
	const [openAt, setOpenAt] = usePageSlot(OpenAt);
	const { name, pages, screens, comments, round, style } = held.data;

	const pageOf = (comment: string): string | undefined => {
		const on = comments.find(({ id }) => id === comment)?.screen;

		return screens.find(({ id }) => id === on)?.page;
	};

	const [first] = useState(openAt?.mockup === mockup ? openAt.comment : undefined);
	const [chosen, setChosen] = useState(first === undefined ? undefined : pageOf(first));
	const [tool, setTool] = useState<Tool>("comment");
	const [isBefore, setBefore] = useState(false);

	const [open, setOpen] = useState<Opened | undefined>(
		first === undefined ? undefined : { comment: first, from: Symbol("link") },
	);

	const [isListing, setListing] = useState(false);
	const [isNoting, setNoting] = useState(false);
	const [isPlaying, setPlaying] = useState(false);
	const [following, setFollowing] = useState<string>();
	const [isOther, setOther] = useState(false);
	const page = pages.find(({ id }) => id === chosen) ?? pages[0];
	const shown = shownOf(held, chosen);
	const followed = people.here.find(({ by }) => by.key === following)?.by;

	const isRedrawn =
		shown === "canvas" && screens.some((each) => each.page === page?.id && each.round === round && round > 1);

	const hasChat = session !== undefined && !isNarrow;

	const openThread = useOpenThread(setOpen);

	const openListed = (comment: string): void => {
		setListing(false);

		if (comment === open?.comment && !isListing) {
			setOpen(undefined);

			return;
		}

		setFollowing(undefined);
		setBefore(false);
		setChosen(pageOf(comment));
		setOpen({ comment, from: Symbol("list") });
	};

	useEffect(() => {
		setOpenAt(null);
	}, [setOpenAt]);

	const list = { held, people, pi, open: open?.comment, onOpen: openListed };

	return (
		<>
			{isListing && !hasChat ? (
				<CommentsPage
					{...list}
					onBack={() => {
						setListing(false);
					}}
				/>
			) : null}
			<div className={styles["main"]} hidden={isListing && !hasChat}>
				<header className={styles["head"]}>
					<Modal.Title className={styles["title"]}>{name}</Modal.Title>
					<PageTabs
						onChoose={(id) => {
							setFollowing(undefined);
							setChosen(id);
						}}
						held={held}
						page={page}
						shown={shown}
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
					<OtherScheme isOther={isOther} onChange={setOther} shown={shown} style={style} />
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
						<>
							<CommentsButton
								held={held}
								onPress={() => {
									setListing(true);
								}}
							/>
							<Close />
						</>
					)}
				</header>
				{shown === "system" ? <MockupSystem held={held} isOther={isOther} session={workspace} /> : null}
				{shown === "built" ? <BuiltPage held={held} /> : null}
				<div className={styles["stage"]} hidden={shown !== "canvas"}>
					<Canvas
						camera={camera}
						following={followed?.key}
						held={held}
						isBefore={isBefore && isRedrawn}
						isOther={isOther}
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
						onOpen={openThread}
						open={open}
						page={page}
						people={people}
						pi={pi}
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
				<BesideChat camera={camera}>
					<Side {...list} session={session} title={placeName}>
						<Close />
					</Side>
				</BesideChat>
			) : null}
			{isPlaying && page !== undefined ? (
				<Player
					held={held}
					isOther={isOther}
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

/** Shows the thread of a comment that was pressed on the canvas. */
export function useOpenThread(setOpen: (open: Opened | undefined) => void): (comment: string | undefined) => void {
	return useCallback(
		(comment) => {
			setOpen(comment === undefined ? undefined : { comment });
		},
		[setOpen],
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

/** What of a mockup shows: a page of screens, how the build compares, or the design system. */
export type Shown = "canvas" | "built" | "system";

const BUILT = "built";
const SYSTEM = "system";

/** What the tab `chosen` shows; the canvas where there is nothing else to. */
export function shownOf({ data: { checks, style } }: HeldMockup, chosen: string | undefined): Shown {
	if (chosen === BUILT && checks.length > 0) {
		return "built";
	}

	return chosen === SYSTEM && style.look !== null ? "system" : "canvas";
}

/** Shows the look's other version; nothing where it has only one. */
export function OtherScheme({
	style,
	shown,
	isOther,
	onChange,
}: {
	readonly style: Style;
	readonly shown: Shown;
	readonly isOther: boolean;
	readonly onChange: (isOther: boolean) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return shown === "built" || !hasOther(style) ? null : (
		<Button
			aria-pressed={isOther}
			className={styles["toggle"]}
			hierarchy="secondary"
			onClick={() => {
				onChange(!isOther);
			}}
		>
			{t(schemeOf(style, true))}
		</Button>
	);
}

/** The pages by name, then what was built and the design system; nothing while there is only one of all these. */
export function PageTabs({
	held,
	page,
	shown,
	onChoose,
}: {
	readonly held: HeldMockup;
	readonly page: Page | undefined;
	readonly shown: Shown;
	readonly onChoose: (page: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { pages, checks, style } = held.data;
	const only = pages.length === 1 ? pages[0] : undefined;

	const tabs = [
		...pages.map(({ id, title }) => ({
			id,
			title: only?.title === "Page 1" ? t("screensTab") : title,
			isHere: shown === "canvas" && id === page?.id,
		})),
		...(checks.length === 0 ? [] : [{ id: BUILT, title: t("builtTab"), isHere: shown === "built" }]),
		...(style.look === null ? [] : [{ id: SYSTEM, title: t("systemTab"), isHere: shown === "system" }]),
	];

	return tabs.length < 2 ? null : (
		<nav aria-label={t("pages")} className={styles["pages"]}>
			{tabs.map(({ id, title, isHere }) => (
				<button
					aria-current={isHere ? "page" : undefined}
					data-apart={id === SYSTEM || undefined}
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
