// The line by the message box that says when the session wakes up by itself, and lets a person change that.
import { Button } from "@earendil-works/elanor-react";
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { HistoryIcon, useAction, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { WakeUp } from "../contract.ts";
import styles from "./routines.module.css";
import { useNow } from "./use-now.ts";
import { comes, useWords } from "./words.ts";

const READ = ["wake"] as const;
const LATER_MINUTES = 10;

export function WakeLine({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <SessionWakes session={session} />;
}

function SessionWakes({ session }: { readonly session: SessionId }): ReactNode {
	const listed = useThings(session, { kind: WakeUp, from: "here" });
	const wakes = listed.kind === "ready" ? listed.rows.flatMap((row) => idOf(WakeUp, row) ?? []) : [];

	return wakes.map((wake) => <Line key={wake} session={session} wake={wake} />);
}

function Line({
	session,
	wake,
}: {
	readonly session: SessionId;
	readonly wake: NonNullable<ReturnType<typeof idOf<typeof WakeUp>>>;
}): ReactNode {
	const t = useWords();
	const hold = useThing(WakeUp, session, wake, READ);
	const action = useAction();
	const now = useNow();

	if (hold.kind !== "ready") {
		return null;
	}

	const { at, text, every } = hold.held.data.wake;
	const { change } = hold.held.can;

	return (
		<div className={styles["wake"]} data-wake-line="">
			<HistoryIcon />
			<span className={styles["cut"]} title={text}>
				{t("wakes", text)}
			</span>
			<span className={styles["wakeWhen"]}>
				{every === 0 ? comes(at, now, t) : `${comes(at, now, t)}, ${t("everyLine", every)}`}
			</span>
			{change === undefined ? null : (
				<span className={styles["wakeActs"]}>
					<Button
						disabled={action.pending}
						hierarchy="tertiary"
						onClick={() => void action.run(async (context) => change.now({}, context))}
					>
						{t("now")}
					</Button>
					<Button
						disabled={action.pending}
						hierarchy="tertiary"
						onClick={() => void action.run(async (context) => change.later({ minutes: LATER_MINUTES }, context))}
					>
						{t("later")}
					</Button>
					<Button
						disabled={action.pending}
						hierarchy="tertiary"
						onClick={() => void action.run(async (context) => change.end({}, context))}
					>
						{t("stop")}
					</Button>
				</span>
			)}
		</div>
	);
}
