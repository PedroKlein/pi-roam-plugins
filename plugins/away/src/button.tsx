// The one button in the title bar, and the popover it opens.
import { Button, SegmentedControl } from "@earendil-works/elanor-react";
import { type Context, MyMarks, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ErrorLine,
	Popover,
	useAction,
	useHeld,
	useMessages,
	usePopup,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute, TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactElement, useCallback, useId, useSyncExternalStore } from "react";
import {
	type AlertsState,
	type Awake,
	AwakeUntil,
	AwakeWhile,
	Away,
	FOREVER,
	Muted,
	PausedUntil,
} from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./button.module.css";
import { BellIcon, CupIcon } from "./icons.tsx";
import { useIsOwner, useShownWorkspace } from "./page.tsx";

const HOUR_MS = 3_600_000;

/** "Until tomorrow" ends at this hour. */
const MORNING = 8;

const MAC = ["awake", "alerts"] as const;
const INFO = ["info"] as const;
const NOTHING = [] as const;

export function AwayButton(): ReactElement | null {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const hold = useHeld(Away, useIsOwner() ? {} : undefined, MAC);
	const [pausedUntil] = usePreference(PausedUntil);
	const paused = useIsAhead(pausedUntil);

	if (hold.kind !== "ready") {
		return null;
	}

	const { awake, alerts } = hold.held.data;
	const isAwake = awake.state === "awake";

	return (
		<TitleBarItem id="pedroklein.away.button">
			<Popover.Root popup={popup}>
				<Popover.Trigger
					render={
						<Button
							aria-label={t(isAwake ? "buttonAwake" : "button")}
							className={styles["button"]}
							data-away=""
							density="compact"
							hierarchy="tertiary"
						/>
					}
				>
					<span className={styles["icons"]}>
						<span className={isAwake ? styles["awake"] : undefined}>
							<CupIcon full={isAwake} />
						</span>
						<BellIcon off={paused || alerts === "denied" || alerts === "unavailable"} />
					</span>
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Positioner align="end" sideOffset={4}>
						<Popover.Popup aria-label={t("button")} className={styles["panel"]}>
							<KeepAwake awake={awake} />
							<Alerts
								onLeave={() => {
									popup.onOpenChange(false);
								}}
								state={alerts}
							/>
						</Popover.Popup>
					</Popover.Positioner>
				</Popover.Portal>
			</Popover.Root>
		</TitleBarItem>
	);
}

function KeepAwake({ awake }: { readonly awake: Awake }) {
	const { t } = useMessages(messages);
	const [until, setUntil] = usePreference(AwakeUntil);
	const [mode, setMode] = usePreference(AwakeWhile);
	const held = useIsAhead(until);
	const byHand = until === FOREVER ? "always" : "hour";
	const byAgents = mode === "working" ? "working" : undefined;

	const title = {
		awake: t("staysAwake"),
		"may-sleep": t("maySleep"),
		"low-battery": t("lowBattery"),
		unavailable: t("awakeUnavailable"),
	}[awake.state];

	return (
		<>
			<Choice
				aside={t("working", awake.working)}
				hint={t("awakeHint")}
				onPick={async (picked, ctx) => {
					if (picked === "hour" || picked === "always") {
						await setUntil(picked === "hour" ? Date.now() + HOUR_MS : FOREVER, ctx);

						return;
					}

					await setUntil(0, ctx);

					if (picked === "working") {
						await setMode("working", ctx);
					}
				}}
				options={[
					{ value: "working", label: t("whileWorking") },
					{ value: "hour", label: t("oneHour") },
					{ value: "always", label: t("untilStopped") },
				]}
				title={title}
				value={held ? byHand : byAgents}
			/>
			<hr className={styles["line"]} />
		</>
	);
}

function Alerts({ state, onLeave }: { readonly state: AlertsState; readonly onLeave: () => void }) {
	const { t } = useMessages(messages);
	const shown = useShownWorkspace();
	const [until, setUntil] = usePreference(PausedUntil);
	const paused = useIsAhead(until);
	const chosen = until === tomorrow() ? "tomorrow" : "hour";
	const settings = useModalRouteHref()(MeModalRoute, ["preferences"]);

	return (
		<>
			{state === "denied" || state === "unavailable" ? (
				<p className={styles["notice"]}>{t(state === "denied" ? "denied" : "alertsUnavailable")}</p>
			) : null}
			{shown === undefined ? null : <SessionAlerts key={shown} workspace={shown} />}
			<Choice
				onPick={async (picked, ctx) => {
					if (picked === undefined || picked === "off") {
						await setUntil(0, ctx);
					} else {
						await setUntil(picked === "hour" ? Date.now() + HOUR_MS : tomorrow(), ctx);
					}
				}}
				options={[
					{ value: "off", label: t("pauseOff") },
					{ value: "hour", label: t("oneHour") },
					{ value: "tomorrow", label: t("untilTomorrow") },
				]}
				title={t("pause")}
				value={paused ? chosen : "off"}
			/>
			<a className={styles["link"]} href={settings} onClick={onLeave}>
				{t("settings")}
			</a>
		</>
	);
}

/** The session shown, muted or not: the person's own mark on it, read from its place's list. */
function SessionAlerts({ workspace }: { readonly workspace: WorkspaceId }) {
	const { t } = useMessages(messages);
	const own = useWorkspace(workspace, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const isSession = info?.kind === SessionWorkspace.name;
	const parent = useWorkspace(isSession ? (info.parent ?? undefined) : undefined, NOTHING);
	const children = useWatch(parent.kind === "ready" ? parent.held.plain.children : undefined);
	const presence = children?.rows.find((row) => row.workspace === workspace)?.presence;
	const marks = useHeld(MyMarks, isSession ? {} : undefined, NOTHING);

	if (presence?.kind !== "present" || marks.kind !== "ready") {
		return null;
	}

	const { plain } = marks.held;

	return (
		<Choice
			onPick={async (picked, ctx) => {
				if (picked !== undefined) {
					await plain.set({ workspace, row: workspace, mark: Muted.name, value: picked === "off" }, ctx);
				}
			}}
			options={[
				{ value: "on", label: t("on") },
				{ value: "off", label: t("off") },
			]}
			title={t("sessionAlerts")}
			value={presence.marks[Muted.name] === true ? "off" : "on"}
		/>
	);
}

/** A titled choice saved at once. `onPick` gets `undefined` when the chosen one is pressed again. */
function Choice<T extends string>({
	title,
	aside,
	hint,
	options,
	value,
	onPick,
}: {
	readonly title: string;
	readonly aside?: string;
	readonly hint?: string;
	readonly options: readonly { readonly value: T; readonly label: string }[];
	readonly value: T | undefined;
	readonly onPick: (picked: T | undefined, ctx: Context) => Promise<void>;
}) {
	const saving = useAction();
	const id = useId();

	return (
		<div className={styles["choice"]}>
			<div className={styles["head"]}>
				<span className={styles["title"]} id={id}>
					{title}
				</span>
				{aside === undefined ? null : <span className={styles["aside"]}>{aside}</span>}
			</div>
			<SegmentedControl.Root<T>
				aria-labelledby={id}
				className={styles["segments"]}
				onValueChange={([picked]) => {
					void saving.overlap(async (ctx) => onPick(picked, ctx));
				}}
				value={value === undefined ? [] : [value]}
			>
				{options.map((option) => (
					<SegmentedControl.Item key={option.value} value={option.value}>
						{option.label}
					</SegmentedControl.Item>
				))}
			</SegmentedControl.Root>
			{hint === undefined ? null : <p className={styles["hint"]}>{hint}</p>}
			{saving.error === undefined ? null : <ErrorLine text={saving.error} />}
		</div>
	);
}

/** Whether `time` is still to come, drawn again when it passes. */
function useIsAhead(time: number): boolean {
	const onPassed = useCallback(
		(passed: () => void) => {
			const left = time - Date.now();
			const timer = left > 0 && time !== FOREVER ? setTimeout(passed, left) : undefined;

			return () => {
				clearTimeout(timer);
			};
		},
		[time],
	);

	return useSyncExternalStore(onPassed, () => time > Date.now());
}

function tomorrow(): number {
	const date = new Date();
	date.setDate(date.getDate() + 1);

	return date.setHours(MORNING, 0, 0, 0);
}
