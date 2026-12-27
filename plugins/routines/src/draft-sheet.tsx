// The sheet that builds a routine by hand, or changes one.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, PickRow, RowList, SheetFrame, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { type Draft, type DraftAnswer, LEAST, Making } from "../contract.ts";
import { DraftFields } from "./draft-fields.tsx";
import type { PlaceHere } from "./places-here.ts";
import styles from "./routines.module.css";
import { useWords } from "./words.ts";

const NO_READ = [] as const;

export const blankDraft = (place: WorkspaceId): Draft => ({
	place,
	name: "",
	zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	prompt: "",
	rounds: 1,
	needs: "",
	...LEAST,
});

export function DraftSheet({
	first,
	places,
	keep = false,
	onSaved,
	onClose,
}: {
	readonly first: Draft;
	/** Where it may live, for a new one. */
	readonly places?: readonly PlaceHere[];
	/** Leaves it on or off as it is. */
	readonly keep?: boolean;
	readonly onSaved: (routine: WorkspaceId) => void;
	readonly onClose: () => void;
}): ReactNode {
	const t = useWords();
	const [draft, setDraft] = useState(first);
	const making = useHeld(Making, {}, NO_READ);
	const action = useAction();
	const ready = making.kind === "ready" && draft.name.trim() !== "" && draft.prompt.trim() !== "";

	const save = async (how: DraftAnswer["how"]): Promise<void> => {
		const saved = await action.run(async (context) => {
			if (making.kind !== "ready") {
				throw new Error(t("notReady"));
			}

			return making.held.plain.save({ how, draft }, context);
		});

		if (saved.kind === "done") {
			onClose();
			onSaved(saved.value);
		}
	};

	return (
		<SheetFrame onClose={onClose} title={first.routine === undefined ? t("newRoutine") : t("editRoutine")}>
			<div className={styles["form"]}>
				{places === undefined ? null : (
					<RowList>
						<PickRow
							label={t("inPlace")}
							onPick={(place) => {
								setDraft({ ...draft, place });
							}}
							options={places.map(({ place, name }) => ({ value: place, label: name }))}
							value={draft.place}
						/>
					</RowList>
				)}
				<DraftFields draft={draft} onChange={setDraft} />
				<ErrorLine text={action.error} />
				<div className={styles["actions"]}>
					<Button
						data-routine-save=""
						disabled={!ready}
						onClick={() => void save(keep ? "keep" : "on")}
						pending={action.pending}
					>
						{keep ? t("save") : t("turnOn")}
					</Button>
					{keep ? null : (
						<Button disabled={!ready || action.pending} hierarchy="secondary" onClick={() => void save("once")}>
							{t("tryOnce")}
						</Button>
					)}
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}
