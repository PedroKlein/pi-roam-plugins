// An artifact as it is open in one tab. What stands in it reads what is said, who is here and how the kind speaks from
// here, so that a kind passes nothing on.
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { createContext, type ReactNode, useContext, useEffect, useEffectEvent, useState } from "react";
import { messages } from "../messages.ts";
import { Talk, Viewer } from "../share/contract.ts";
import { type KindWords, type Opened, type Room, type RoomProps, TALK_READ } from "../share/web.tsx";
import { OpenAt } from "./open-at.ts";
import { usePeople } from "./people.tsx";
import { InPlace, type PlaceOfArtifact } from "./sending.tsx";

const NOTHING = [] as const;
const Here = createContext<{ readonly room: Room; readonly words: Required<KindWords> } | undefined>(undefined);

export function useRoom(): Room {
	return useHere().room;
}

/** The kind's own words for its pieces. */
export function useWords(): Required<KindWords> {
	return useHere().words;
}

function useHere() {
	const here = useContext(Here);

	if (here === undefined) {
		throw new Error("artifacts: this part stands in an ArtifactRoom");
	}

	return here;
}

export function ArtifactRoom(props: RoomProps): ReactNode {
	const { workspace, artifact, kind } = props;
	const talk = useHeld(Talk, { workspace, artifact }, TALK_READ);

	return talk.kind !== "ready" ? null : (
		<InPlace artifact={artifact} kind={kind} workspace={workspace}>
			{(place) => <Entered {...props} place={place} talk={talk.held} />}
		</InPlace>
	);
}

function Entered({
	workspace,
	artifact,
	words,
	acts,
	onShow,
	children,
	talk,
	place: { name: place, session, pi },
}: RoomProps & { readonly talk: Room["talk"]; readonly place: PlaceOfArtifact }): ReactNode {
	const { t } = useMessages(messages);
	const people = usePeople(talk, workspace, acts);
	const action = useAction(talk);
	const [tab] = useState<string>(uuidv7);
	const mayJoin = talk.can.join === undefined ? "look" : "join";
	useHeld(Viewer, { workspace, artifact, tab, can: talk.can.edit === undefined ? mayJoin : "all" }, NOTHING);
	const { comments } = talk.data;

	const [openAt, setOpenAt] = usePageSlot(OpenAt);

	const [open, setOpen] = useState<Opened | undefined>(
		openAt?.artifact === artifact ? { comment: openAt.comment, from: Symbol("link") } : undefined,
	);

	useEffect(() => {
		setOpenAt(null);
	}, [setOpenAt]);

	const show = useEffectEvent((): void => {
		const line = open?.from === undefined ? undefined : comments.find(({ id }) => id === open.comment);

		if (line !== undefined) {
			onShow?.(line.on);
		}
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: what is opened is what to show, once.
	useEffect(() => {
		show();
	}, [open]);

	const move: Room["move"] = (moving) => {
		const { read } = talk.can;

		if (people.isShared && read !== undefined) {
			void action.overlap(async (context) => read.move({ tab, moving }, context));
		}
	};

	const room: Room = {
		workspace,
		artifact,
		comments,
		people,
		talk,
		place,
		...(session === undefined ? {} : { session }),
		pi,
		open,
		setOpen,
		move,
	};

	const all = {
		whole: t("whole"),
		noComments: t("noComments"),
		nothingOpen: t("nothingOpen"),
		partGone: t("partGone"),
		back: t("back"),
		...words,
	};

	return <Here value={{ room, words: all }}>{children(room)}</Here>;
}
