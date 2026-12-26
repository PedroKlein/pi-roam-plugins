// The rows in the person's own preferences.
import type { Preference } from "@earendil-works/pi-roam/v1";
import { ErrorLine, SwitchRow, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import type { ReactElement } from "react";
import { AlertText, AskAlerts, AwakeWhile, BatteryFloor, RunAlerts } from "../contract.ts";
import { messages } from "../messages.ts";

const FLOORS = [50, 30, 20, 10];

export function AskAlertsRow(props: PreferenceControlProps): ReactElement {
	return <PreferenceSwitch {...props} preference={AskAlerts} />;
}

export function TextRow(props: PreferenceControlProps): ReactElement {
	return <PreferenceSwitch {...props} preference={AlertText} />;
}

export function RunAlertsRow(props: PreferenceControlProps): ReactElement {
	const { t } = useMessages(messages);
	const [value, set] = usePreference(RunAlerts);

	return (
		<PreferenceChoice
			{...props}
			onPick={set}
			options={[
				{ value: "long", label: t("runsLong") },
				{ value: "all", label: t("runsAll") },
				{ value: "none", label: t("runsNone") },
			]}
			value={value}
		/>
	);
}

export function AwakeRow(props: PreferenceControlProps): ReactElement {
	const { t } = useMessages(messages);
	const [value, set] = usePreference(AwakeWhile);

	return (
		<PreferenceChoice
			{...props}
			onPick={set}
			options={[
				{ value: "working", label: t("awakeWorking") },
				{ value: "never", label: t("awakeNever") },
			]}
			value={value}
		/>
	);
}

export function BatteryRow(props: PreferenceControlProps): ReactElement {
	const { t } = useMessages(messages);
	const [value, set] = usePreference(BatteryFloor);

	return (
		<PreferenceChoice
			{...props}
			onPick={set}
			options={[
				...FLOORS.map((floor) => ({ value: floor, label: t("batteryDownTo", floor) })),
				{ value: 0, label: t("batteryAny") },
			]}
			value={value}
		/>
	);
}

function PreferenceSwitch({
	label,
	description,
	preference,
}: PreferenceControlProps & { readonly preference: Preference<boolean> }) {
	const [on, set] = usePreference(preference);
	const saving = useAction();

	return (
		<>
			<SwitchRow
				checked={on}
				description={description}
				label={label}
				onChange={(next) => {
					void saving.overlap(async (ctx) => set(next, ctx));
				}}
			/>
			{saving.error === undefined ? null : (
				<li>
					<ErrorLine text={saving.error} />
				</li>
			)}
		</>
	);
}
