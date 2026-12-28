// The sheet that builds a routine by hand, or changes one.
import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, PickRow, RowList, SheetFrame, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { type Draft, type DraftAnswer, Making } from "../contract.ts";
import { clashes } from "./at-once.ts";
import { valuesProblem } from "./blanks.ts";
import { FillFields } from "./blanks-field.tsx";
import { DraftFields, WhereField } from "./draft-fields.tsx";
import { DraftView } from "./draft-view.tsx";
import type { PlaceHere } from "./places-here.ts";
import styles from "./routines.module.css";
import { stepsProblem } from "./walk.ts";
import { useWords } from "./words.ts";

const NO_READ = [] as const;

/** Whether `draft` says all a routine needs, but for its blanks. */
export const isWhole = (draft: Draft): boolean =>
	draft.name.trim() !== "" &&
	(draft.steps === undefined
		? (draft.command ?? draft.prompt).trim() !== ""
		: stepsProblem(draft.steps) === undefined) &&
	draft.starts.every((start) => start.kind !== "lines" || start.command.trim() !== "") &&
	!clashes(draft);

export function DraftSheet({
	first,
	places,
	keep = false,
	fill = false,
	onSaved,
	onClose,
}: {
	readonly first: Draft;
	/** Where it may live, for a new one. */
	readonly places?: readonly PlaceHere[];
	/** Leaves it on or off as it is. */
	readonly keep?: boolean;
	/** Shows it to fill in and read, until the person wants to edit it. */
	readonly fill?: boolean;
	readonly onSaved: (routine: WorkspaceId) => void;
	readonly onClose: () => void;
}): ReactNode {
	const t = useWords();
	const [draft, setDraft] = useState(first);
	const { at: _at, ...shown } = draft;
	const [filling, setFilling] = useState(fill);
	const problem = valuesProblem(draft.blanks, []);
	const making = useHeld(Making, {}, NO_READ);
	const action = useAction();
	const ready = making.kind === "ready" && isWhole(draft);

	const mode = first.routine === undefined ? t("newRoutine") : t("editRoutine");
	const title = fill ? first.name : mode;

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
		<SheetFrame onClose={onClose} title={title}>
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
				{filling ? (
					<>
						<FillFields
							blanks={draft.blanks}
							onChange={(blanks) => {
								setDraft({ ...draft, blanks });
							}}
						/>
						<WhereField draft={draft} onChange={setDraft} />
						<DraftView draft={shown} runsAs={t("you")} />
					</>
				) : (
					<DraftFields draft={draft} onChange={setDraft} />
				)}
				{keep || problem === undefined ? null : <p className={styles["quiet"]}>{problem}</p>}
				<ErrorLine text={action.error} />
				<div className={styles["actions"]}>
					<Button
						data-routine-save=""
						disabled={!ready || (!keep && draft.starts.length > 0 && problem !== undefined)}
						onClick={() => void save(keep ? "keep" : "on")}
						pending={action.pending}
					>
						{keep ? t("save") : t("turnOn")}
					</Button>
					{keep ? null : (
						<Button
							disabled={!ready || action.pending || problem !== undefined}
							hierarchy="secondary"
							onClick={() => void save("once")}
						>
							{t("tryOnce")}
						</Button>
					)}
					{filling ? (
						<Button
							data-routine-edit=""
							hierarchy="tertiary"
							onClick={() => {
								setFilling(false);
							}}
						>
							{t("editAll")}
						</Button>
					) : null}
					<Button hierarchy="tertiary" onClick={onClose}>
						{t("cancel")}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}
