// A pet in the middle of a movement: turned, stretched and dressed as its trick says, or on its way up a wall.
import type { ReactNode } from "react";
import type { Mood, Pet, Step, Trick } from "./pet.ts";
import styles from "./pets.module.css";
import { Sprite, spriteSize } from "./sprite.tsx";
import { dressedFor } from "./tricks.ts";

const CLIMB_MS = 120;

export function Posed(props: {
	readonly pet: Pet;
	readonly scale: number;
	readonly shown: { readonly mood: Mood; readonly left: boolean; readonly isClimbing: boolean };
	readonly step: Step | undefined;
	readonly trick: Trick | undefined;
}): ReactNode {
	const { pet, scale, shown, step, trick } = props;
	const [width, height] = spriteSize(pet, scale);
	const { ms = 0, by: [right = 0, down = 0] = [], turn = 0, stretch: [wide = 100, high = 100] = [] } = step ?? {};
	const way = shown.left ? -1 : 1;

	const [x, y, degrees] = shown.isClimbing
		? [(width - height) / 2, 0, -90]
		: [way * right * scale, down * scale, way * turn];

	const transitionDuration = `${String(shown.isClimbing ? CLIMB_MS : ms)}ms`;

	return (
		<div
			className={styles["pose"]}
			data-climbing={shown.isClimbing ? "" : undefined}
			data-trick={trick?.name}
			style={{
				inlineSize: width,
				blockSize: height,
				transitionDuration,
				translate: `${String(x)}px ${String(y)}px`,
				rotate: `${String(degrees)}deg`,
			}}
		>
			<div
				className={styles["pose"]}
				style={{ transitionDuration, scale: `${String(wide / 100)} ${String(high / 100)}` }}
			>
				<Sprite left={shown.left} mood={shown.mood} pet={dressedFor(pet, trick)} scale={scale} />
			</div>
		</div>
	);
}
