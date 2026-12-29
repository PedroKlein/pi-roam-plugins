// A pet in its moods, and the button that keeps it.
import { Button } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Owned } from "../contract.ts";
import { useAway, useMine } from "./around.ts";
import type { Mood, Pet } from "./pet.ts";
import styles from "./pets-page.module.css";
import { Sprite } from "./sprite.tsx";
import { useWords } from "./words.ts";

const SHOWN = [
	["calm", "moodCalm"],
	["work", "moodWork"],
	["ask", "moodAsk"],
	["done", "moodDone"],
	["failed", "moodFailed"],
	["sleep", "moodSleep"],
] as const satisfies readonly (readonly [Mood, string])[];

export function Preview({ pet, children }: { readonly pet: Pet; readonly children?: ReactNode }): ReactNode {
	const t = useWords();
	const mine = useMine();
	const keeping = useAction();
	const [kept, setKept] = useState<Pet>();
	const away = useAway();
	const own = mine === undefined || mine.isNew ? [] : [...mine.pets, ...away];
	const before = own.length === 1 ? own[0] : own.find((one) => one.pet.name === pet.name);

	const keep = async (inPlaceOf?: Owned) => {
		const done = await keeping.run(async (context) => {
			if (mine === undefined) {
				throw new Error(t("cantKeep"));
			}

			await mine.send.keep({ id: inPlaceOf?.id ?? uuidv7(), pet, place: inPlaceOf?.place ?? null }, context);
		});

		if (done.kind === "done") {
			setKept(pet);
		}
	};

	return (
		<div className={styles["preview"]} data-pet-preview={pet.name}>
			<div className={styles["about"]}>
				<span className={styles["grow"]}>
					<b>{pet.name}</b>
					<small>{pet.about}</small>
				</span>
				{kept === pet ? (
					<output>{t("kept", pet.name)}</output>
				) : (
					<>
						{before === undefined ? null : (
							<Button
								data-pet-replace=""
								hierarchy="secondary"
								onClick={() => void keep(before)}
								pending={keeping.pending}
							>
								{t("keepInstead", before.pet.name)}
							</Button>
						)}
						<Button data-pet-keep="" onClick={() => void keep()} pending={keeping.pending}>
							{t("keep")}
						</Button>
					</>
				)}
			</div>
			<ErrorLine text={keeping.error} />
			<ul className={styles["moods"]}>
				{SHOWN.map(([mood, label]) => (
					<li key={mood}>
						<Sprite mood={mood} pet={pet} scale={3} />
						{t(label)}
					</li>
				))}
			</ul>
			{children}
		</div>
	);
}
