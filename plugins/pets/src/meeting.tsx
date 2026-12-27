// Pets meet: in a session several people have open, everyone's pet comes out onto the message box for a moment.
import type { SelectionRow, SessionId } from "@earendil-works/pi-roam/v1";
import { SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useState } from "react";
import { Look, Meeting, Meets, type Owned, type Visitor } from "../contract.ts";
import { type PlaceHere, useShown } from "./around.ts";
import { keeperOf } from "./care.ts";
import type { Pet } from "./pet.ts";
import styles from "./pets.module.css";
import { Sprite, spriteSize } from "./sprite.tsx";
import { FIRST } from "./starters.ts";
import { type Grounds, useWalk } from "./walk.ts";
import { useWords } from "./words.ts";

const STAY_MS = 20_000;
const COUNT = ["count"] as const;
const VISITORS = ["visitors"] as const;
const PET = ["pet"] as const;
const MOST = 5;

/** Who came by, until they have greeted each other, and which of the person's own pets greets them. */
export function useMeeting(
	pets: readonly Owned[],
	places: readonly PlaceHere[],
	rows: readonly SelectionRow[] | undefined,
	isBusy: boolean,
): { readonly visitors: readonly Visitor[]; readonly pet: string | undefined } {
	const [meets] = usePreference(Meets);
	const shown = useShown();
	const here = rows?.find(({ row }) => row === shown);
	const session = meets && !isBusy && here !== undefined ? (here.row as SessionId) : undefined;
	const presence = useHeld(SessionPresence, session === undefined ? undefined : { session }, COUNT);
	const isShared = presence.kind === "ready" && presence.held.data.count > 1;
	const above = places.find(({ place }) => place === here?.parent)?.above ?? [];
	const own = keeperOf(pets, above)?.id ?? "";
	const hold = useHeld(Meeting, session !== undefined && isShared ? { session, pet: own } : undefined, VISITORS);
	const visitors = hold.kind === "ready" ? hold.held.data.visitors : NOBODY;
	const who = visitors.map(({ person, pet }) => `${person} ${pet}`).join();
	const [greeted, setGreeted] = useState("");

	useEffect(() => {
		const timer = setTimeout(setGreeted, who === "" ? 0 : STAY_MS, who);

		return () => {
			clearTimeout(timer);
		};
	}, [who]);

	const isOver = who === "" || greeted === who;

	return { visitors: isOver ? NOBODY : visitors.slice(0, MOST), pet: isOver ? undefined : own };
}

const NOBODY: readonly Visitor[] = [];

export function Visitors(props: {
	readonly visitors: readonly Visitor[];
	readonly grounds: Grounds;
	readonly scale: number;
}): ReactNode {
	const { visitors, grounds, scale } = props;

	return visitors.map((visitor, slot) => (
		<Guest grounds={grounds} key={visitor.person} scale={scale} slot={slot} visitor={visitor} />
	));
}

interface GuestProps {
	readonly visitor: Visitor;
	readonly grounds: Grounds;
	readonly scale: number;
	readonly slot: number;
}

function Guest(props: GuestProps): ReactNode {
	const { pet: id } = props.visitor;
	const hold = useHeld(Look, id === "" ? undefined : { id }, PET);
	const seen = hold.kind === "ready" ? hold.held.data.pet : null;
	const pet = id === "" ? FIRST : seen;

	return pet === null ? null : <Greeting {...props} pet={pet} />;
}

function Greeting({ visitor, grounds, scale, slot, pet }: GuestProps & { readonly pet: Pet }): ReactNode {
	const t = useWords();
	const [width, height] = spriteSize(pet, scale);
	const { box } = grounds;
	const x = Math.max(box.left, box.right - (slot + 2) * (width + 24) - 100);
	const [entrance] = useState({ ground: box, x: box.left, mood: "walk" } as const);
	const { step } = useWalk({ ground: box, x, mood: "done" }, grounds, width, entrance);

	return (
		<div
			className={styles["resident"]}
			data-visitor={pet.name}
			style={{
				insetInlineStart: step.x,
				insetBlockEnd: step.bottom,
				inlineSize: width,
				blockSize: height,
				transitionDuration: `${String(step.ms)}ms`,
			}}
		>
			<Sprite label={t("petOf", pet.name, visitor.name)} left={step.left} mood={step.mood} pet={pet} scale={scale} />
			<span aria-hidden="true" className={styles["tag"]}>
				{t("petOf", pet.name, visitor.name)}
			</span>
		</div>
	);
}
