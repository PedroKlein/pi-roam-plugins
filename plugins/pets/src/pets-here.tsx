// The person's pets on whatever page shows: each lives at the sidebar's foot, does its own thing, and comes over to the
// message box when somebody it looks after has a question.
import type { RequestView, SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useMemo, useState } from "react";
import { AsleepUntil, Failed, Finished, Free, type Owned, Questions, Size, type Way } from "../contract.ts";
import { type PlaceHere, useAsked, useEnded, useMine, usePlaces, useSessions } from "./around.ts";
import { keeperOf } from "./care.ts";
import { useMeeting, Visitors } from "./meeting.tsx";
import { AskNote, Badge, StatusNote, ToldNote } from "./notes.tsx";
import styles from "./pets.module.css";
import { useRoutine } from "./routine.ts";
import { type Ended, isWorking } from "./runs.ts";
import { Sprite, spriteSize } from "./sprite.tsx";
import { type Grounds, useGrounds, useWalk } from "./walk.ts";
import { useWords } from "./words.ts";

const SHOWN_MAX = 4;
const LATER_MS = 15 * 60_000;
const GAP = 8;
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
			const isOver = way === "over" || (way === "home" && errand.kind === "ask" && grounds.rail === undefined);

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
					mayWander={free === "wander"}
					onLater={() => {
						setNapUntil(Date.now() + LATER_MS);
						setOpen(undefined);
					}}
					onOpen={(isOpen) => {
						setOpen(isOpen ? owned.id : undefined);
					}}
					onTold={told}
					open={noteOf(owned.id)}
					owned={owned}
					places={places}
					scale={SCALES[size]}
					{...rowOf(owned, isOver)}
				/>
			))}
			<Visitors grounds={grounds} scale={SCALES[size]} visitors={meeting.visitors} />
		</div>
	);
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
	readonly mayWander: boolean;
	/** Whether its note is open, and whether it opened by itself. */
	readonly open: "itself" | "pressed" | undefined;
	readonly places: readonly PlaceHere[];
	readonly onOpen: (isOpen: boolean) => void;
	readonly onLater: () => void;
	readonly onTold: (ended: Ended) => void;
}

function Resident(props: ResidentProps): ReactNode {
	const { owned, errand, grounds, isOver, slot, isAlone, scale, mayWander, open, places, onOpen, onLater, onTold } =
		props;

	const t = useWords();
	const { pet } = owned;
	const isOpen = open !== undefined;
	const [width, height] = spriteSize(pet, scale);
	const ground = isOver ? grounds.box : (grounds.rail ?? grounds.box);
	const room = Math.max(0, ground.right - ground.left - width);

	const routine = useRoutine(
		pet,
		errand.kind === "told" && errand.ended.failed !== undefined ? "failed" : errand.kind,
		mayWander,
		isOpen,
	);

	const home = isOver ? room - CLEAR - slot * (width + GAP) : Math.min(room, slot * (width - GAP));
	const x = Math.round(ground.left + (isOver || routine.at === undefined ? Math.max(0, home) : routine.at * room));
	const { step, standStill } = useWalk({ ground, x, mood: routine.mood }, grounds, width);
	const isThere = step.ground === ground.name && (step.ms === 0 || open === "pressed");
	const beside = isAlone ? "before" : "above";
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
		insetInlineStart: step.x,
		insetBlockEnd: step.bottom,
		inlineSize: width,
		blockSize: height,
		transitionDuration: `${String(step.ms)}ms`,
		"--above": `${String(step.bottom + height)}px`,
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
			data-ground={step.ground}
			data-pet={pet.name}
			style={style}
		>
			<button
				aria-expanded={isOpen}
				aria-label={waiting.length > 0 ? t("petWaits", pet.name, waiting.length) : pet.name}
				className={styles["body"]}
				onClick={() => {
					onOpen(!isOpen);
				}}
				onPointerEnter={({ currentTarget }) => {
					if (step.mood === "walk" && (errand.kind === "free" || errand.kind === "work")) {
						standStill(Math.round(currentTarget.getBoundingClientRect().left));
					}
				}}
				type="button"
			>
				<Sprite left={step.left} mood={step.mood} pet={pet} scale={scale} />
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
