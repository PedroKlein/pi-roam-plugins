// What the person can do about the time of a focus: stop the clock and let it go on, and for a pomodoro move its rounds.
import { epochNow } from "@earendil-works/pi-roam/v1";
import { MoreHorizIcon, Popover, useAction, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import type { ReactNode } from "react";
import { Pacing, Pausing, type Pomodoro } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { type FocusHere, useFocus, useTimeLeft } from "./focus-here.ts";
import { CupIcon, PauseIcon, PlayIcon } from "./icons.tsx";
import { Minutes, roundAfter, useMoves } from "./pomodoro.tsx";

export function TimeActs({ here }: { readonly here: FocusHere }): ReactNode {
	const isOver = useTimeLeft(here)?.minutes === 0;
	const { pomodoro } = here;

	return (
		<span className={styles["timeActs"]}>
			{isOver || pomodoro?.isBreak === true ? null : <Pause here={here} />}
			{pomodoro === undefined ? null : <Moves pausedAt={here.clock.pausedAt} pomodoro={pomodoro} />}
		</span>
	);
}

function Pause({ here: { focus, pomodoro, clock } }: { readonly here: FocusHere }): ReactNode {
	const { t } = useMessages(messages);
	const [, setFocus] = useFocus();
	const [, setPacing] = usePreference(Pacing);
	const [, setPausing] = usePreference(Pausing);
	const flipping = useAction();
	const { pending, error } = flipping;
	const { since, until, pausedAt } = clock;

	if (until === null) {
		return null;
	}

	const pause = async () =>
		flipping.run(async (context) => {
			await setPausing({ since, until, at: epochNow() }, context);

			if (pomodoro === undefined) {
				await setFocus({ ...focus, until: null }, context);
			}
		});

	const goOn = async (from: number) =>
		flipping.run(async (context) => {
			const stood = epochNow() - from;
			const moved = { since: since + stood, until: until + stood };

			await (pomodoro === undefined
				? setFocus({ ...focus, ...moved }, context)
				: setPacing({ ...pomodoro, ...moved }, context));
		});

	return (
		<>
			{error === undefined ? null : <small role="alert">{error}</small>}
			{pausedAt === undefined ? (
				<Round icon={<PauseIcon />} label={t("pause")} onClick={() => void pause()} pending={pending} />
			) : (
				<Round icon={<PlayIcon />} isMain label={t("goOn")} onClick={() => void goOn(pausedAt)} pending={pending} />
			)}
		</>
	);
}

interface MovesProps {
	readonly pomodoro: Pomodoro;
	readonly pausedAt: number | undefined;
}

function Moves({ pomodoro, pausedAt }: MovesProps): ReactNode {
	const { t } = useMessages(messages);
	const { pending, error, takeBreak, startRound } = useMoves(pomodoro);

	return (
		<>
			{error === undefined ? null : <small role="alert">{error}</small>}
			{pomodoro.isBreak ? (
				<Round
					icon={<PlayIcon />}
					isMain
					label={t("startRound", roundAfter(pomodoro))}
					onClick={() => void startRound()}
					pending={pending}
				/>
			) : (
				<Round icon={<CupIcon />} label={t("breakNow")} onClick={() => void takeBreak()} pending={pending} />
			)}
			<More pausedAt={pausedAt} pomodoro={pomodoro} />
		</>
	);
}

function More({ pomodoro, pausedAt }: MovesProps): ReactNode {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const { addTime, startAgain, setMinutes, error } = useMoves(pomodoro, pausedAt);

	const act = (move: () => Promise<unknown>) => () => {
		popup.onOpenChange(false);
		void move();
	};

	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				aria-label={t("moreForRound")}
				render={<button className={styles["round"]} title={t("moreForRound")} type="button" />}
			>
				<MoreHorizIcon />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="bottom" sideOffset={6}>
					<Popover.Popup aria-label={t("moreForRound")} className={styles["roundMore"]} data-round-more="">
						<button onClick={act(addTime)} type="button">
							{t("fiveMore")}
						</button>
						{pomodoro.isBreak ? null : (
							<button onClick={act(startAgain)} type="button">
								{t("roundAgain")}
							</button>
						)}
						<Minutes
							line={error ?? t("fromNextRound")}
							onRest={(rest) => void setMinutes({ rest })}
							onWork={(work) => void setMinutes({ work })}
							rest={pomodoro.rest}
							work={pomodoro.work}
						/>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function Round(props: {
	readonly label: string;
	readonly icon: ReactNode;
	readonly isMain?: boolean;
	readonly pending: boolean;
	readonly onClick: () => void;
}): ReactNode {
	const { label, icon, isMain = false, pending, onClick } = props;

	return (
		<button
			aria-label={label}
			className={styles["round"]}
			data-main={isMain ? "" : undefined}
			disabled={pending}
			onClick={onClick}
			title={label}
			type="button"
		>
			{icon}
		</button>
	);
}
