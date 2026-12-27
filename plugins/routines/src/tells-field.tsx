// Who hears what came out of a run, as a person picks it, and in words.
import type { SelectionRow, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import { PickRow, RowList, useSelection, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { SessionsHere, type Tells } from "../contract.ts";
import styles from "./routines.module.css";
import { useWords, type Words } from "./words.ts";

const INFO = ["info"] as const;
const WHEN = { news: "tellsNews", always: "tellsAlways", failed: "tellsFailed" } as const;

export function TellsField({
	tells: { to, when },
	place,
	onChange,
}: {
	readonly tells: Tells;
	readonly place: WorkspaceId;
	readonly onChange: (tells: Tells) => void;
}): ReactNode {
	const t = useWords();
	const hold = useSelection(SessionsHere, { workspace: place });
	const rows: readonly SelectionRow<WorkspaceId>[] = hold.kind === "ready" ? hold.rows : [];
	// The runs of routines are sessions too, one level further down.
	const sessions = rows.filter(({ parent }) => parent === place);
	const [first] = sessions;

	const pick = (kind: Tells["to"]["kind"]): void => {
		if (kind !== "session") {
			onChange({ to: { kind }, when });
		} else if (first !== undefined) {
			onChange({ to: { kind, session: sessionOf(first.row) }, when });
		}
	};

	return (
		<div className={styles["starts"]}>
			<RowList>
				<PickRow<Tells["to"]["kind"]>
					label={t("tells")}
					onPick={pick}
					options={[
						{ value: "inbox", label: t("tellsInbox") },
						...(first === undefined && to.kind !== "session"
							? []
							: [{ value: "session" as const, label: t("tellsSession") }]),
						{ value: "nobody", label: t("tellsNobody") },
					]}
					value={to.kind}
				/>
				{to.kind === "session" ? (
					<PickRow<SessionId>
						description={t("sessionNote")}
						label={t("tellsSession")}
						onPick={(session) => {
							onChange({ to: { kind: "session", session }, when });
						}}
						options={sessions.map(({ row, name }) => ({ value: sessionOf(row), label: name }))}
						value={to.session}
					/>
				) : null}
				{to.kind === "nobody" ? null : (
					<PickRow<Tells["when"]>
						label={t("tellsWhen")}
						onPick={(next) => {
							onChange({ to, when: next });
						}}
						options={(["news", "always", "failed"] as const).map((value) => ({ value, label: t(WHEN[value]) }))}
						value={when}
					/>
				)}
			</RowList>
		</div>
	);
}

const toWords = (kind: Tells["to"]["kind"], session: string, t: Words): string =>
	kind === "inbox" ? t("tellsInbox") : session || t("tellsSession");

/** Who hears of it and when, in a line. */
export function TellsLine({ tells: { to, when } }: { readonly tells: Tells }): ReactNode {
	const t = useWords();
	const session = useWorkspace(to.kind === "session" ? to.session : undefined, INFO);
	const name = session.kind === "ready" ? session.held.data.info.name : "";

	return to.kind === "nobody" ? t("tellsNobody") : t("tellsLine", toWords(to.kind, name, t), t(WHEN[when]));
}
