import { Button, Dropdown, IconButton, Input, SegmentedControl, Switch } from "@earendil-works/elanor-react";
import { isPlainStep, parseKey, stepText } from "@earendil-works/pi-roam/v1";
import { CloseSmallIcon } from "@earendil-works/pi-roam/v1/web";
import { appleDevice, isModifierKey, keyLabel, pressedOf, pressedStep } from "@earendil-works/pi-roam/v1/web/kit";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import type { App } from "../contract.ts";
import styles from "./apps-page.module.css";
import { useWords } from "./words.ts";

/** Stands for "where Pi works" among the repos. */
const WORKS = "";

interface AppFormProps {
	readonly app: App;
	/** The workstream's repos, as `host/owner/repo`. */
	readonly repos: readonly string[];
	readonly isPending: boolean;
	/** Nothing for who may only look. */
	readonly onSave: ((app: App) => void | Promise<void>) | undefined;
	readonly onRemove: (() => void) | undefined;
}

export function AppForm({ app, repos, isPending, onSave, onRemove }: AppFormProps): ReactNode {
	const t = useWords();
	const [draft, setDraft] = useState(app);
	const [pattern, setPattern] = useState(app.pattern ?? "");
	const id = useId();
	const isOff = onSave === undefined;
	const isBad = !isPattern(pattern);
	const isWhole = draft.name.trim() !== "" && draft.command.trim() !== "" && !isBad;
	const choices = [...new Set([WORKS, ...repos, ...(app.repo === undefined ? [] : [app.repo])])];
	const nameOf = (repo: string): string => (repo === WORKS ? t("whereWorksChoice") : (repo.split("/").at(-1) ?? repo));

	const change = (part: Partial<App>): void => {
		setDraft({ ...draft, ...part });
	};

	return (
		<form
			className={styles["form"]}
			onSubmit={(event) => {
				event.preventDefault();

				if (isWhole) {
					const { pattern: _before, ...rest } = draft;
					const name = draft.name.trim();
					const command = draft.command.trim();
					void onSave?.({ ...rest, name, command, ...(pattern !== "" && { pattern }) });
				}
			}}
		>
			<div className={styles["fields"]}>
				<div className={styles["field"]}>
					<label htmlFor={`${id}-name`}>{t("name")}</label>
					<Input
						id={`${id}-name`}
						disabled={isOff}
						maxLength={60}
						name="name"
						onValueChange={(name) => {
							change({ name });
						}}
						value={draft.name}
					/>
				</div>
				<div className={styles["field"]}>
					<label htmlFor={`${id}-command`}>{t("command")}</label>
					<Input
						id={`${id}-command`}
						autoCapitalize="off"
						className={styles["mono"]}
						disabled={isOff}
						maxLength={2000}
						name="command"
						onValueChange={(command) => {
							change({ command });
						}}
						spellCheck={false}
						value={draft.command}
					/>
				</div>
				<div className={styles["field"]}>
					<b id={`${id}-repo`}>{t("opensIn")}</b>
					<Dropdown.Root
						disabled={isOff}
						items={choices.map((value) => ({ value, label: nameOf(value) }))}
						onValueChange={(next) => {
							const { repo: _before, ...rest } = draft;
							setDraft(next === null || next === WORKS ? rest : { ...rest, repo: next });
						}}
						value={draft.repo ?? WORKS}
					>
						<Dropdown.Trigger aria-labelledby={`${id}-repo`} data-app-repo="">
							<Dropdown.Value />
							<Dropdown.Icon />
						</Dropdown.Trigger>
						<Dropdown.Portal>
							<Dropdown.Positioner>
								<Dropdown.Popup>
									<Dropdown.List>
										{choices.map((value) => (
											<Dropdown.Item key={value} value={value}>
												<Dropdown.ItemText>{nameOf(value)}</Dropdown.ItemText>
											</Dropdown.Item>
										))}
									</Dropdown.List>
								</Dropdown.Popup>
							</Dropdown.Positioner>
						</Dropdown.Portal>
					</Dropdown.Root>
					<span className={styles["quiet"]}>{t("orOneRepo")}</span>
				</div>
				<div className={styles["field"]}>
					<b>{t("showsAs")}</b>
					<SegmentedControl.Root<App["shows"]>
						aria-label={t("showsAs")}
						disabled={isOff}
						onValueChange={([shows]) => {
							if (shows !== undefined) {
								change({ shows });
							}
						}}
						value={[draft.shows]}
					>
						<SegmentedControl.Item value="window">{t("window")}</SegmentedControl.Item>
						<SegmentedControl.Item value="beside">{t("beside")}</SegmentedControl.Item>
					</SegmentedControl.Root>
				</div>
				<KeyField
					isOff={isOff}
					onChange={(key) => {
						const { key: _before, ...rest } = draft;
						setDraft(key === undefined ? rest : { ...rest, key });
					}}
					value={draft.key}
				/>
				<hr />
				<Choice
					hint={t("tellsHint")}
					isOff={isOff}
					isOn={draft.tells}
					label={t("tells")}
					onChange={(tells) => {
						change({ tells });
					}}
				/>
				{draft.tells ? (
					<div className={styles["field"]}>
						<label htmlFor={`${id}-pattern`}>{t("prints")}</label>
						<Input
							id={`${id}-pattern`}
							autoCapitalize="off"
							className={styles["mono"]}
							disabled={isOff}
							maxLength={300}
							name="pattern"
							onValueChange={setPattern}
							spellCheck={false}
							value={pattern}
						/>
						<span className={styles["quiet"]} data-bad={isBad}>
							{t(isBad ? "badPattern" : "printsHint")}
						</span>
					</div>
				) : null}
				<Choice
					hint={t("mayStartHint")}
					isOff={isOff}
					isOn={draft.agents}
					label={t("mayStart")}
					onChange={(agents) => {
						change({ agents });
					}}
				/>
			</div>
			{isOff ? null : (
				<footer className={styles["acts"]}>
					{onRemove === undefined ? (
						<span />
					) : (
						<Button disabled={isPending} hierarchy="tertiary" onClick={onRemove}>
							{t("remove")}
						</Button>
					)}
					<Button disabled={!isWhole} hierarchy="primary" pending={isPending} type="submit">
						{t("save")}
					</Button>
				</footer>
			)}
		</form>
	);
}

interface ChoiceProps {
	readonly label: string;
	readonly hint: string;
	readonly isOn: boolean;
	readonly isOff: boolean;
	readonly onChange: (isOn: boolean) => void;
}

function Choice({ label, hint, isOn, isOff, onChange }: ChoiceProps): ReactNode {
	return (
		<div className={styles["choice"]}>
			<span className={styles["words"]}>
				<b>{label}</b>
				<span className={styles["quiet"]}>{hint}</span>
			</span>
			<Switch.Root aria-label={label} checked={isOn} disabled={isOff} onCheckedChange={onChange}>
				<Switch.Thumb />
			</Switch.Root>
		</div>
	);
}

interface KeyFieldProps {
	readonly value: string | undefined;
	readonly isOff: boolean;
	readonly onChange: (key: string | undefined) => void;
}

/** Takes the key a person presses in it. */
function KeyField({ value, isOff, onChange }: KeyFieldProps): ReactNode {
	const id = useId();
	const t = useWords();
	const parsed = value === undefined ? undefined : parseKey(value);

	const onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === "Tab" || event.key === "Escape" || isModifierKey(event.key)) {
			return;
		}

		event.preventDefault();
		const step = pressedStep(pressedOf(event.nativeEvent), appleDevice());

		// A key without a modifier would be taken from everything a person types.
		if (!isPlainStep(step)) {
			event.stopPropagation();
			onChange(stepText(step));
		} else if (event.key === "Backspace") {
			onChange(undefined);
		}
	};

	return (
		<div className={styles["field"]}>
			<label htmlFor={id}>{t("key")}</label>
			<span className={styles["keyField"]}>
				<Input
					id={id}
					data-app-key=""
					disabled={isOff}
					onKeyDown={onKeyDown}
					placeholder={t("pressKey")}
					readOnly
					value={parsed !== undefined && "steps" in parsed ? keyLabel(parsed.steps, appleDevice()) : (value ?? "")}
				/>
				{value === undefined || isOff ? null : (
					<IconButton
						aria-label={t("removeKey")}
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							onChange(undefined);
						}}
					>
						<CloseSmallIcon />
					</IconButton>
				)}
			</span>
		</div>
	);
}

function isPattern(text: string): boolean {
	try {
		return new RegExp(text) instanceof RegExp;
	} catch {
		return false;
	}
}
