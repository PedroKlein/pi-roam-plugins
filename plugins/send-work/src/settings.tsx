// The rows in a person's own preferences.
import { KeyboardKey } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHeld, useMessages, ValueRow } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { DAY_MS, FindsWith, KeptFor, OpensWith, type Shortcut, Speaks } from "../contract.ts";
import { messages } from "../messages.ts";
import { useMac } from "./mac-here.ts";
import styles from "./settings.module.css";

const EVERY_PLACE = { under: PI_WORKSPACE, kind: "", containers: true, makes: "", activity: false } as const;
const LIST = ["list"] as const;
const HOUR_MS = 3_600_000;
const MODIFIERS = /^(?:Alt|Control|Meta|Shift)/;

export function ShortcutRow({ label, description }: PreferenceControlProps): ReactNode {
	const { t } = useMessages(messages);
	const [shortcut, set] = usePreference(OpensWith);
	const saving = useAction();
	const [isAsking, setAsking] = useState(false);
	const mac = useMac();
	const problem = mac?.now.shortcut;

	if (mac?.now.box === "unavailable") {
		return null;
	}

	const save = (next: Shortcut | null) => {
		setAsking(false);
		void saving.overlap(async (ctx) => set(next, ctx));
	};

	const press = (event: KeyboardEvent) => {
		if (!isAsking || event.key === "Tab") {
			return;
		}

		event.preventDefault();
		event.stopPropagation();
		const { code, ctrlKey: control, altKey: option, shiftKey: shift, metaKey: command } = event;

		if (code === "Escape") {
			setAsking(false);
		} else if (code === "Backspace") {
			save(null);
		} else if (!MODIFIERS.test(code) && (control || option || command)) {
			save({ code, control, option, shift, command });
		}
	};

	return (
		<>
			<ValueRow
				control={
					<button
						className={styles["keys"]}
						data-shortcut=""
						onBlur={() => {
							setAsking(false);
						}}
						onClick={() => {
							setAsking(true);
						}}
						onKeyDown={press}
						type="button"
					>
						{isAsking ? t("pressKeys") : <Keys none={t("noShortcut")} shortcut={shortcut} />}
					</button>
				}
				description={description}
				label={label}
			/>
			{saving.error === undefined && (problem ?? "") === "" ? null : (
				<li>
					<ErrorLine text={saving.error ?? problem} />
				</li>
			)}
		</>
	);
}

function Keys({ shortcut, none }: { readonly shortcut: Shortcut | null; readonly none: string }): ReactNode {
	if (shortcut === null) {
		return none;
	}

	const { control, option, shift, command, code } = shortcut;
	const signs = `${control ? "⌃" : ""}${option ? "⌥" : ""}${shift ? "⇧" : ""}${command ? "⌘" : ""}`;

	return <KeyboardKey>{`${signs} ${code.replace(/^(?:Key|Digit)/, "")}`}</KeyboardKey>;
}

export function LanguageRow(props: PreferenceControlProps): ReactNode {
	const { t } = useMessages(messages);
	const [language, set] = usePreference(Speaks);
	const names = new Intl.DisplayNames(["en"], { type: "language" });

	const languages = (useMac()?.now.languages ?? [])
		.map((value) => ({ value, label: names.of(value) ?? value }))
		.toSorted((a, b) => a.label.localeCompare(b.label));

	return languages.length === 0 ? null : (
		<PreferenceChoice
			{...props}
			onPick={set}
			options={[{ value: "", label: t("macLanguage") }, ...languages]}
			value={language}
		/>
	);
}

export function KeptRow(props: PreferenceControlProps): ReactNode {
	const { t } = useMessages(messages);
	const [kept, set] = usePreference(KeptFor);

	return (
		<PreferenceChoice
			{...props}
			onPick={set}
			options={[
				{ value: HOUR_MS, label: t("afterHour") },
				{ value: DAY_MS, label: t("afterDay") },
				{ value: 7 * DAY_MS, label: t("afterWeek") },
				{ value: 30 * DAY_MS, label: t("afterMonth") },
			]}
			value={kept}
		/>
	);
}

export function ModelRow({ label, description }: PreferenceControlProps): ReactNode {
	const [model, set] = usePreference(FindsWith);
	const saving = useAction();
	const offered = useSessionModels(usePi(), "new");

	return (
		<>
			<ValueRow
				control={
					<ModelPicker
						models={offered.kind === "ready" ? offered.rows : undefined}
						onChange={(next) => {
							void saving.overlap(async (ctx) => set(next, ctx));
						}}
						onNone={() => {
							void saving.overlap(async (ctx) => set(null, ctx));
						}}
						value={model}
						variant="ghost"
					/>
				}
				description={description}
				label={label}
			/>
			{saving.error === undefined ? null : (
				<li>
					<ErrorLine text={saving.error} />
				</li>
			)}
		</>
	);
}

/** Pi itself, by the id that its models go by. */
function usePi(): WorkspaceId | undefined {
	const hold = useHeld(RolePlaces, EVERY_PLACE, LIST);

	return hold.kind === "ready" ? hold.held.data.list.rows[0]?.path[0]?.workspace : undefined;
}
