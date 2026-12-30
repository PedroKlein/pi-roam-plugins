// An artifact's two layouts: large, over the whole page with the session's chat beside it, and small, in a tab.
import { Button, IconButton, Modal } from "@earendil-works/elanor-react";
import { CloseIcon, useLinks, useMessages, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useRef, useState } from "react";
import { messages } from "../messages.ts";
import type { LargeProps, SmallProps } from "../share/web.tsx";
import { openBeside } from "./beside.ts";
import { BesideChat } from "./beside-chat.tsx";
import { CommentsButton, CommentsPage } from "./comment-list.tsx";
import styles from "./large.module.css";
import { WhoIsHere } from "./people.tsx";
import { useRoom } from "./room.tsx";
import { Side } from "./side.tsx";
import small from "./small.module.css";

const NOTHING = [] as const;

export function Window({ close, children }: { readonly close: () => void; readonly children: ReactNode }): ReactNode {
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
						{children}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

export function Large({
	name,
	nav,
	actions,
	children,
	close,
	asides = NOTHING,
	onFollow,
	onResize,
}: LargeProps): ReactNode {
	const { t } = useMessages(messages);
	const isNarrow = useNarrowViewport();
	const links = useLinks();
	const { workspace, artifact, session } = useRoom();
	const { isListing, setListing, show } = useListing();
	const hasChat = session !== undefined && !isNarrow;
	const isList = isListing && !hasChat;

	return (
		<>
			{isList ? <Listed name={name} onBack={setListing} onOpen={show} /> : null}
			<div className={styles["main"]} hidden={isList}>
				<header className={styles["head"]}>
					<Modal.Title className={styles["title"]}>{name}</Modal.Title>
					{nav}
					<span className={styles["space"]} />
					<WhoIsHere onFollow={onFollow} />
					{actions}
					{hasChat ? (
						<button
							className={styles["small"]}
							onClick={() => {
								close();

								if (!openBeside(workspace, artifact)) {
									links.open({ kind: "thing", workspace, thing: artifact });
								}
							}}
							type="button"
						>
							{t("makeSmall")}
						</button>
					) : (
						<>
							<CommentsButton
								onPress={() => {
									setListing(true);
								}}
							/>
							<Close />
						</>
					)}
				</header>
				{children}
			</div>
			{hasChat ? (
				<BesideChat onResize={onResize}>
					<Side asides={asides} onOpen={show} session={session}>
						<Close />
					</Side>
				</BesideChat>
			) : null}
		</>
	);
}

export function Small({ name, nav, actions, children, onLarge }: SmallProps): ReactNode {
	const { t } = useMessages(messages);
	const { artifact } = useRoom();
	const { isListing, setListing, show } = useListing();

	return (
		<div className={small["small"]} data-artifact={artifact}>
			{isListing ? <Listed name={name} onBack={setListing} onOpen={show} /> : null}
			<header className={small["bar"]} hidden={isListing}>
				{nav}
				<span className={small["space"]} />
				<WhoIsHere onFollow={onLarge} />
				<CommentsButton
					onPress={() => {
						setListing(true);
					}}
				/>
				{actions}
				<Button hierarchy="primary" onClick={onLarge}>
					{t("openLarge")}
				</Button>
			</header>
			<div className={small["stage"]} hidden={isListing}>
				{children}
			</div>
		</div>
	);
}

function Listed({
	name,
	onBack,
	onOpen,
}: {
	readonly name: string;
	readonly onBack: (isListing: boolean) => void;
	readonly onOpen: (comment: string) => void;
}): ReactNode {
	return (
		<CommentsPage
			name={name}
			onBack={() => {
				onBack(false);
			}}
			onOpen={onOpen}
		/>
	);
}

/** Whether every comment shows in place of the artifact, and a way from one of them to its thread. */
function useListing() {
	const { open, setOpen } = useRoom();
	const [isListing, setListing] = useState(false);

	const show = (comment: string): void => {
		setListing(false);
		setOpen(comment === open?.comment && !isListing ? undefined : { comment, from: Symbol("list") });
	};

	return { isListing, setListing, show };
}

function Close(): ReactNode {
	const { t } = useMessages(messages);

	return (
		<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
			<CloseIcon />
		</Modal.Close>
	);
}
