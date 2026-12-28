// The person's pets on whatever page shows: each lives at the sidebar's foot, does its own thing, and comes over to the
// message box when somebody it looks after has a question.
import type { RequestView, SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useCommand, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import {
	type CSSProperties,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useEffectEvent,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	AsleepUntil,
	Failed,
	Finished,
	Free,
	type Owned,
	type Post,
	Posts,
	Questions,
	Size,
	type Way,
} from "../contract.ts";
import { type PlaceHere, useAsked, useEnded, useMine, usePlaces, useSessions } from "./around.ts";
import { keeperOf } from "./care.ts";
import { CallOver, SendHome } from "./commands.ts";
import { useMeeting, Visitors } from "./meeting.tsx";
import { AskNote, Badge, StatusNote, ToldNote } from "./notes.tsx";
import styles from "./pets.module.css";
import { type Freedom, useRoutine } from "./routine.ts";
import { type Ended, isWorking } from "./runs.ts";
import { Sprite, spriteSize } from "./sprite.tsx";
import { type Grounds, useGrounds, useWalk } from "./walk.ts";
import { useWords } from "./words.ts";

const SHOWN_MAX = 4;
const LATER_MS = 15 * 60_000;
const GAP = 8;
/** A press that moves further than this carries the pet. */
const HAND = 6;
const NOTE_WIDE = 340;
/** Where a hand holds it, from its feet up. */
const HELD = 0.5;
/** Pi shows who is there at the message box's top right corner. */
const CLEAR = 100;

export const SCALES = { small: 2, normal: 3, large: 4 } as const;

/** What a pet is up to, the most pressing first. */
type Errand =
	| { readonly kind: "asleep" }
	| { readonly kind: "ask" | "nap"; readonly asked: readonly RequestView[] }
	| { readonly kind: "told"; readonly ended: Ended }
	| { readonly kind: "meet" }
	| { readonly kind: "work" | "free"; readonly working: readonly SelectionRow[] };

const PRESSING: readonly Errand["kind"][] = ["ask", "told", "meet", "nap", "work", "free", "asleep"];

export function PetsHere(): ReactNode {
	const mine = useMine();
	const [asleepUntil] = usePreference(AsleepUntil);
	const isAsleep = useBefore(asleepUntil);

	return mine === undefined ? null : <Residents isAsleep={isAsleep} pets={mine.pets} />;
}

function Residents({ pets, isAsleep }: { readonly pets: readonly Owned[]; readonly isAsleep: boolean }): ReactNode {
	const grounds = useGrounds();
	const places = usePlaces();
	const rows = useSessions();
	const asked = useAsked();
	const { ended, told } = useEnded(rows);
	const [questions] = usePreference(Questions);
	const [finished] = usePreference(Finished);
	const [failed] = usePreference(Failed);
	const [free] = usePreference(Free);
	const [size] = usePreference(Size);
	const [napUntil, setNapUntil] = useState(0);
	const isNapping = useBefore(napUntil);
	const waiting = questions === "off" || isAsleep ? NONE : asked;
	const [open, setOpen] = useOpenNote(isNapping ? undefined : waiting.at(-1));
	const meeting = useMeeting(pets, places, rows, isAsleep || grounds.box.name !== "box");

	const { postOf, post, postAll } = usePosts();
	const isNarrow = useNarrowViewport();

	useCommand(CallOver, () => {
		postAll(pets, { over: true });
	});

	useCommand(SendHome, () => {
		postAll(pets, { over: false });
	});

	const of = useMemo(() => {
		const above = new Map(places.map((place) => [place.place, place.above]));
		const parents = new Map((rows ?? []).map((row) => [row.row as WorkspaceId, row.parent]));

		return (workspace: WorkspaceId): string | undefined => {
			const parent = parents.get(workspace) ?? workspace;

			return keeperOf(pets, above.get(parent) ?? [parent])?.id;
		};
	}, [pets, places, rows]);

	const errandOf = ({ id }: Owned): Errand => {
		if (isAsleep) {
			return { kind: "asleep" };
		}

		const own = waiting.filter(({ workspace }) => of(workspace) === id);

		const news = ended.find(
			(one) => of(one.session) === id && (one.failed === undefined ? finished : failed) !== "off",
		);

		const working = (rows ?? []).filter((row) => isWorking(row) && of(row.row as WorkspaceId) === id);

		if (own.length > 0 && !isNapping) {
			return { kind: "ask", asked: own };
		}

		if (news !== undefined) {
			return { kind: "told", ended: news };
		}

		if (meeting.pet === id) {
			return { kind: "meet" };
		}

		return own.length > 0 ? { kind: "nap", asked: own } : { kind: working.length > 0 ? "work" : "free", working };
	};

	const noteOf = (id: string): ResidentProps["open"] => {
		if (open.asked !== undefined) {
			return of(open.asked) === id ? "itself" : undefined;
		}

		return open.pet === id ? "pressed" : undefined;
	};

	const wayOf = (errand: Errand): Way => {
		switch (errand.kind) {
			case "ask":
			case "nap":
				return questions;
			case "told":
				return errand.ended.failed === undefined ? finished : failed;
			case "meet":
				return "over";
			case "work":
			case "free":
				return free === "hide" ? "off" : "home";
			case "asleep":
				return "home";
		}
	};

	const all = pets
		.map((owned) => {
			const errand = errandOf(owned);
			const way = wayOf(errand);
			// A question is never lost with a folded sidebar.
			const isCalled = !isNarrow && way !== "off" && postOf(owned.id).over;
			const isLost = way === "home" && errand.kind === "ask" && grounds.rail === undefined;
			const isOver = way === "over" || isCalled || isLost;

			return { owned, errand, isOver, isShown: way !== "off" && (isOver || grounds.rail !== undefined) };
		})
		.filter(({ isShown }) => isShown)
		.sort((a, b) => PRESSING.indexOf(a.errand.kind) - PRESSING.indexOf(b.errand.kind))
		.slice(0, SHOWN_MAX);

	const rowOf = ({ id }: Owned, isOver: boolean) => {
		const row = all.filter((each) => each.isOver === isOver);

		return { slot: row.findIndex(({ owned }) => owned.id === id), isAlone: row.length === 1 };
	};

	return (
		<div data-pets="">
			{all.map(({ owned, errand, isOver }) => (
				<Resident
					errand={errand}
					grounds={grounds}
					isOver={isOver}
					key={owned.id}
					freedom={free === "wander" ? freedomOf(postOf(owned.id)) : "still"}
					onLater={() => {
						setNapUntil(Date.now() + LATER_MS);
						setOpen(undefined);
					}}
					onOpen={(isOpen) => {
						setOpen(isOpen ? owned.id : undefined);
					}}
					onPost={(change) => {
						post(owned.id, change);
					}}
					onTold={told}
					open={noteOf(owned.id)}
					owned={owned}
					places={places}
					post={isNarrow ? undefined : postOf(owned.id)}
					scale={SCALES[size]}
					{...rowOf(owned, isOver)}
				/>
			))}
			<Visitors grounds={grounds} scale={SCALES[size]} visitors={meeting.visitors} />
		</div>
	);
}

function freedomOf({ stays }: Post): Freedom {
	return stays ? "stay" : "wander";
}

/** Where the person told each pet to be. */
function usePosts() {
	const [saved, save] = usePreference(Posts);
	const saving = useAction();

	const [own, setOwn] = useState<{ readonly posts: readonly Post[]; readonly over: readonly Post[] }>({
		posts: saved,
		over: saved,
	});

	// What was just said holds until it comes back saved.
	const posts = own.over === saved ? own.posts : saved;
	const postOf = (pet: string): Post => posts.find((one) => one.pet === pet) ?? { pet, over: false, stays: false };

	const set = (changed: readonly Post[]) => {
		const next = [...posts.filter(({ pet }) => !changed.some((one) => one.pet === pet)), ...changed].filter(
			({ over, stays }) => over || stays,
		);

		setOwn({ posts: next, over: saved });
		void saving.overlap(async (ctx) => save(next, ctx));
	};

	return {
		postOf,
		post: (pet: string, change: Partial<Post>) => {
			set([{ ...postOf(pet), ...change }]);
		},
		postAll: (pets: readonly Owned[], change: Partial<Post>) => {
			set(pets.map(({ id }) => ({ ...postOf(id), ...change })));
		},
	};
}

const NONE: readonly RequestView[] = [];

interface ResidentProps {
	readonly owned: Owned;
	readonly errand: Errand;
	readonly grounds: Grounds;
	readonly isOver: boolean;
	/** Its place among the pets on the same ground. */
	readonly slot: number;
	readonly isAlone: boolean;
	readonly scale: number;
	readonly freedom: Freedom;
	readonly post: Post | undefined;
	/** Whether its note is open, and whether it opened by itself. */
	readonly open: "itself" | "pressed" | undefined;
	readonly places: readonly PlaceHere[];
	readonly onOpen: (isOpen: boolean) => void;
	readonly onLater: () => void;
	readonly onPost: (change: Partial<Post>) => void;
	readonly onTold: (ended: Ended) => void;
}

function Resident(props: ResidentProps): ReactNode {
	const { owned, errand, grounds, isOver, slot, isAlone, scale, freedom, open, places, post } = props;
	const { onOpen, onLater, onPost, onTold } = props;

	const t = useWords();
	const { pet } = owned;
	const isOpen = open !== undefined;
	const [width, height] = spriteSize(pet, scale);
	const ground = isOver ? grounds.box : (grounds.rail ?? grounds.box);
	const room = Math.max(0, ground.right - ground.left - width);

	const range = isOver ? Math.max(0, room - CLEAR) : room;

	const {
		now: routine,
		settle,
		perform,
	} = useRoutine(
		pet,
		errand.kind === "told" && errand.ended.failed !== undefined ? "failed" : errand.kind,
		freedom,
		isOpen,
	);

	const home = isOver ? room - CLEAR - slot * (width + GAP) : Math.min(room, slot * (width - GAP));
	const x = Math.round(ground.left + (routine.at === undefined ? Math.max(0, home) : routine.at * range));
	const goal = { ground, x, mood: routine.mood, left: routine.left };
	const { shown, body, standStill, carry, drop } = useWalk(pet, goal, grounds, width);
	const isThere = shown.ground === ground.name && (shown.isThere || open === "pressed");
	const beside = isAlone && x > NOTE_WIDE ? "before" : "above";
	const waiting = errand.kind === "ask" || errand.kind === "nap" ? errand.asked : NONE;

	const leave = useEffectEvent((event: KeyboardEvent) => {
		if (event.key === "Escape") {
			onOpen(false);
		}
	});

	useEffect(() => {
		if (!isOpen) {
			return undefined;
		}

		document.addEventListener("keydown", leave);

		return () => {
			document.removeEventListener("keydown", leave);
		};
	}, [isOpen]);

	const style: CSSProperties & Record<"--above", string> = {
		inlineSize: width,
		blockSize: height,
		"--above": `${String(ground.bottom + height)}px`,
	};

	const hand = useRef<{ readonly x: number; readonly y: number; readonly isCarrying: boolean }>(undefined);
	const wasCarried = useRef(false);

	const take = ({ currentTarget, pointerId, clientX, clientY, button }: PointerEvent) => {
		if (button === 0) {
			currentTarget.setPointerCapture(pointerId);
			hand.current = { x: clientX, y: clientY, isCarrying: false };
		}

		wasCarried.current = false;
	};

	const move = ({ clientX, clientY }: PointerEvent) => {
		const { current } = hand;

		if (current === undefined) {
			return;
		}

		if (!current.isCarrying) {
			if (Math.hypot(clientX - current.x, clientY - current.y) < HAND) {
				return;
			}

			hand.current = { ...current, isCarrying: true };
			onOpen(false);
		}

		carry({ x: clientX - width / 2, bottom: window.innerHeight - clientY - height * HELD });
	};

	const release = ({ clientX }: PointerEvent) => {
		const { current } = hand;
		hand.current = undefined;

		if (current?.isCarrying !== true) {
			return;
		}

		wasCarried.current = true;
		const { rail, box } = grounds;
		const isHome = rail !== undefined && clientX < rail.right;
		const onto = isHome ? rail : box;
		const reach = Math.max(1, onto.right - onto.left - width - (isHome ? 0 : CLEAR));
		const at = Math.min(1, Math.max(0, (clientX - width / 2 - onto.left) / reach));
		settle(at);
		onPost({ over: !isHome });
		drop(onto, Math.round(onto.left + at * reach));
	};

	const note = () => {
		if (!isThere) {
			return null;
		}

		if (errand.kind === "told") {
			return <ToldNote ended={errand.ended} key={errand.ended.session} onDone={onTold} pet={pet} />;
		}

		if (!isOpen) {
			return routine.line === undefined ? null : <p className={styles["line"]}>{routine.line}</p>;
		}

		return waiting.length > 0 ? (
			<AskNote
				asked={waiting}
				folds={open === "itself"}
				onClose={() => {
					onOpen(false);
				}}
				onLater={onLater}
				pet={pet}
			/>
		) : (
			<StatusNote
				isAsleep={errand.kind === "asleep"}
				onPost={onPost}
				onTrick={perform}
				post={post}
				onClose={() => {
					onOpen(false);
				}}
				owned={owned}
				places={places}
				working={errand.kind === "work" ? errand.working : []}
			/>
		);
	};

	return (
		<div
			className={styles["resident"]}
			data-doing={errand.kind}
			data-ground={shown.ground}
			data-pet={pet.name}
			ref={body}
			style={style}
		>
			<button
				aria-expanded={isOpen}
				aria-label={waiting.length > 0 ? t("petWaits", pet.name, waiting.length) : pet.name}
				className={styles["body"]}
				onClick={() => {
					if (!wasCarried.current) {
						onOpen(!isOpen);
					}
				}}
				onPointerCancel={release}
				onPointerDown={take}
				onPointerEnter={() => {
					if (errand.kind === "free" || errand.kind === "work") {
						standStill();
					}
				}}
				onPointerMove={move}
				onPointerUp={release}
				type="button"
			>
				<Sprite left={shown.left} mood={shown.mood} pet={pet} scale={scale} />
			</button>
			{waiting.length > 0 && !(isOpen && isThere) ? <Badge count={waiting.length} /> : null}
			<div aria-live="polite" className={styles["said"]} data-side={isOver ? beside : "after"}>
				{note()}
			</div>
		</div>
	);
}

/** Which note is open: the one of a new question until it was seen, else the one somebody pressed. */
function useOpenNote(newest: RequestView | undefined) {
	const [last, setLast] = useState<{ readonly pressed?: string | undefined; readonly seen?: string | undefined }>({});
	const isNew = newest !== undefined && newest.request !== last.seen;

	return [
		isNew ? { asked: newest.workspace, pet: undefined } : { asked: undefined, pet: last.pressed },
		(pressed: string | undefined) => {
			setLast({ pressed, seen: newest?.request });
		},
	] as const;
}

/** Whether it is still before `until`, with the page told when it no longer is. */
function useBefore(until: number): boolean {
	const [now, setNow] = useState(Date.now);

	useEffect(() => {
		const timer = setTimeout(
			() => {
				setNow(Date.now());
			},
			Math.min(Math.max(0, until - Date.now()), 2 ** 31 - 1),
		);

		return () => {
			clearTimeout(timer);
		};
	}, [until]);

	return until > now;
}
