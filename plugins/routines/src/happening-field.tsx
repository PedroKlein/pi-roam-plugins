// The other routine whose end starts this one, as a person picks it, and what starts a routine in one line.
import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PickRow, RowList, useSelection, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { AllRoutines, type Happening } from "../contract.ts";
import { happeningWords } from "./happening-words.ts";
import { useWords } from "./words.ts";

type AfterRoutine = Extract<Happening, { kind: "routine" }>;

export type HappeningKind = "asks" | "done" | "failed" | "routine";

interface OtherRoutine {
	readonly routine: WorkspaceId;
	readonly name: string;
}

const INFO = ["info"] as const;

export const happeningKind = (on: Happening): HappeningKind => (on.kind === "routine" ? "routine" : on.is);

/** The routines at `place` and below. */
export function useRoutinesIn(place: WorkspaceId): readonly OtherRoutine[] {
	const hold = useSelection(AllRoutines, { workspace: place });
	const rows: readonly SelectionRow<WorkspaceId>[] = hold.kind === "ready" ? hold.rows : [];

	return rows.map(({ row, name }) => ({ routine: row, name }));
}

export function HappeningField({
	on,
	routines,
	onChange,
}: {
	readonly on: AfterRoutine;
	readonly routines: readonly OtherRoutine[];
	readonly onChange: (on: AfterRoutine) => void;
}): ReactNode {
	const t = useWords();

	return (
		<RowList>
			<PickRow<WorkspaceId>
				label={t("whichRoutine")}
				onPick={(routine) => {
					onChange({ ...on, routine });
				}}
				options={routines.map(({ routine, name }) => ({ value: routine, label: name }))}
				value={on.routine}
			/>
			<PickRow<AfterRoutine["is"]>
				label={t("howItEnds")}
				onPick={(is) => {
					onChange({ ...on, is });
				}}
				options={[
					{ value: "ended", label: t("endsAnyhow") },
					{ value: "done", label: t("endsWell") },
					{ value: "failed", label: t("endsFailed") },
				]}
				value={on.is}
			/>
		</RowList>
	);
}

export function HappeningLine({ on }: { readonly on: Happening }): ReactNode {
	const other = useWorkspace(on.kind === "routine" ? on.routine : undefined, INFO);

	return happeningWords(on, other.kind === "ready" ? other.held.data.info.name : "");
}
