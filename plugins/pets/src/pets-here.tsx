// The person's pets on whatever page shows: each lives at the sidebar's foot, does its own thing, and comes over to the
// message box when somebody it looks after has a question.
import { type RequestView, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { useAction, useCommand, useHeld, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
	AsleepUntil,
	Failed,
	Finished,
	Free,
	type FreeTime,
	type Owned,
	type Post,
	Posts,
	Questions,
	Size,
	Thinks,
	type Way,
} from "../contract.ts";
import { type MyPets, useAsked, useEnded, useMine, usePlaces, useSessions, useShown } from "./around.ts";
import { keeperOf } from "./care.ts";
import { CallOver, SendHome } from "./commands.ts";
import { useMeeting, Visitors } from "./meeting.tsx";
import { useMemories } from "./memory.ts";
import { isSame, TRICKS_MAX, type Trick } from "./pet.ts";
import { type Errand, Resident, type ResidentProps } from "./resident.tsx";
import { type Freedom, useTypingSense } from "./routine.ts";
import { type Ended, isWorking } from "./runs.ts";
import { spotsOf } from "./spots.ts";
import { useTalking } from "./talking.ts";
import { type Grounds, useGrounds } from "./walk.ts";

const CURRENT = ["current"] as const;
const SHOWN_MAX = 4;
const LATER_MS = 15 * 60_000;

export const SCALES = { small: 2, normal: 3, large: 4 } as const;

const PRESSING: readonly Errand["kind"][] = ["ask", "told", "meet", "nap", "work", "free", "asleep"];

export function PetsHere(): ReactNode {
	const mine = useMine();
	const [asleepUntil] = usePreference(AsleepUntil);
	const isAsleep = useBefore(asleepUntil);

	const grounds = useGrounds();

	// Where each was put has to be known before the first look at it.
	const isPlaced = useHeld(MyPreferences, { key: Posts.name }, CURRENT).kind === "ready";
	const [wasPlaced, setPlaced] = useState(isPlaced);
	const posts = usePosts();

	if (isPlaced && !wasPlaced) {
		setPlaced(true);
	}

	return mine === undefined || grounds === undefined || !wasPlaced ? null : (
		<Residents grounds={grounds} isAsleep={isAsleep} mine={mine.send} pets={mine.pets} posts={posts} />
	);
}

function Residents(props: {
	readonly pets: readonly Owned[];
	readonly isAsleep: boolean;
	readonly grounds: Grounds;
	readonly mine: MyPets["send"];
	readonly posts: ReturnType<typeof usePosts>;
}): ReactNode {
	const { pets, isAsleep, grounds, mine } = props;
	const places = usePlaces();
	const rows = useSessions();
	const asked = useAsked();
	const { ended, told, promise } = useEnded(rows);
	const spots = useMemo(() => spotsOf(rows ?? [], places), [rows, places]);
	const [questions] = usePreference(Questions);
	const [finished] = usePreference(Finished);
	const [failed] = usePreference(Failed);
	const [free] = usePreference(Free);
	const [size] = usePreference(Size);
	const [napUntil, setNapUntil] = useState(0);
	const isNapping = useBefore(napUntil);
	const waiting = questions === "off" || isAsleep ? NONE : asked;
	/** The pet everyone starts with, once it is kept: it goes on living where it is. */
	const [keptId, setKept] = useState<string>();
	const [open, setOpen] = useOpenNote(isNapping ? undefined : waiting.at(-1));
	const meeting = useMeeting(pets, places, rows, isAsleep || grounds.box.name !== "box");

	const [thinks] = usePreference(Thinks);
	const [, setAsleepUntil] = usePreference(AsleepUntil);
	const saving = useAction();
	const shown = useShown();
	const here = rows?.find(({ row }) => row === shown);

	useTypingSense();

	const { postOf, post, postAll } = props.posts;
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

	const wayOfEnded = (one: Ended) => (one.failed === undefined ? finished : failed);

	const errandOf = ({ id }: Owned): Errand => {
		if (isAsleep) {
			return { kind: "asleep" };
		}

		const own = waiting.filter(({ workspace }) => of(workspace) === id);

		const news = ended.find((one) => of(one.session) === id && (one.isPromised || wayOfEnded(one) !== "off"));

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

		return open.pet === keyOf(id) ? "pressed" : undefined;
	};

	const wayOf = (errand: Errand): Way => {
		switch (errand.kind) {
			case "ask":
			case "nap":
				return questions;
			case "told":
				return wayOfEnded(errand.ended) === "off" ? "home" : wayOfEnded(errand.ended);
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

	const thinksIn = (here ?? rows?.[0])?.row as WorkspaceId | undefined;
	const talking = useTalking();
	const memories = useMemories();
	const [visits, setVisits] = useState<Partial<Record<string, number>>>({});

	const keyOf = (id: string) => (id === keptId ? "" : id);

	const keepTricks = ({ id, pet, place }: Owned, tricks: Trick[]) => {
		const kept = id === "" ? uuidv7() : id;
		void saving.overlap(async (ctx) => mine.keep({ id: kept, pet: { ...pet, tricks }, place }, ctx));

		if (kept !== id) {
			setKept(kept);
			post(kept, { ...postOf(id), pet: kept });
			memories.move(id, kept);
		}
	};

	const tricksWithout = ({ pet }: Owned, trick: string) => (pet.tricks ?? []).filter(({ name }) => name !== trick);

	return (
		<div data-pets="">
			{all.map(({ owned, errand, isOver }) => (
				<Resident
					errand={errand}
					grounds={grounds}
					isOver={isOver}
					key={keyOf(owned.id)}
					freedom={freedomOf(free, postOf(owned.id))}
					onLater={() => {
						setNapUntil(Date.now() + LATER_MS);
						setOpen(undefined);
					}}
					onOpen={(isOpen) => {
						setOpen(isOpen ? keyOf(owned.id) : undefined);

						if (isOpen) {
							talking.leave(owned.id);
						}
					}}
					onPost={(change) => {
						post(owned.id, change);
					}}
					onLearn={(trick) => {
						keepTricks(owned, [...tricksWithout(owned, trick.name), trick].slice(-TRICKS_MAX));
					}}
					onForget={(name) => {
						keepTricks(owned, tricksWithout(owned, name));
					}}
					onVisit={({ name, isTold, ...visit }) => {
						const host = all.find((one) => one.owned.id !== owned.id && isSame(one.owned.pet.name, name));

						if (host !== undefined && isAtEase(host.errand)) {
							const { id } = host.owned;
							setVisits((before) => ({ ...before, [id]: (before[id] ?? 0) + 1 }));

							talking.meet({
								...visit,
								isTold,
								pair: [owned, host.owned],
								memoryOf: memories.toldOf,
								onTalked: (talk) => {
									memories.talked([owned.id, id], talk);
								},
								thinksIn: isTold || thinks ? thinksIn : undefined,
							});
						}
					}}
					company={all
						.filter((one) => one.owned.id !== owned.id && one.isOver === isOver && isAtEase(one.errand))
						.map((one) => one.owned.pet.name)}
					memory={memories.toldOf(owned.id)}
					onRemember={(text) => {
						memories.remember(owned.id, text);
					}}
					onUnremember={(gone) => {
						if (gone === undefined) {
							memories.forgetAll(owned.id);
						} else {
							memories.forget(owned.id, (at) => gone.includes(at + 1));
						}
					}}
					part={talking.partOf(owned.id)}
					others={all.filter((one) => one.owned.id !== owned.id).map((one) => one.owned.pet)}
					visits={visits[owned.id] ?? 0}
					onSleep={(ms) => {
						void saving.overlap(async (ctx) => setAsleepUntil(ms === 0 ? 0 : Date.now() + ms, ctx));
					}}
					onTold={told}
					asked={asked}
					onPromise={promise}
					spots={spots}
					open={noteOf(owned.id)}
					owned={owned}
					post={isNarrow ? undefined : postOf(owned.id)}
					scale={SCALES[size]}
					thinksIn={thinksIn}
					thinks={thinks}
					watched={here !== undefined && of(here.row as WorkspaceId) === owned.id ? here : undefined}
					{...rowOf(owned, isOver)}
				/>
			))}
			<Visitors grounds={grounds} scale={SCALES[size]} visitors={meeting.visitors} />
		</div>
	);
}

function isAtEase({ kind }: Errand): boolean {
	return kind === "free" || kind === "work";
}

function freedomOf(free: FreeTime, { stays }: Post): Freedom {
	if (free === "still" || free === "hide") {
		return "still";
	}

	return stays ? "stay" : free;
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
			({ over, stays, at, without = [], busy }) =>
				over || stays || at !== undefined || without.length > 0 || busy !== undefined,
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
