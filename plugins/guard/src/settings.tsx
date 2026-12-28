// A Guard's rules in a place's Settings, and in the form of Override here.
import { Button, IconButton, Input, SegmentedControl } from "@earendil-works/elanor-react";
import { epochNow, type ThingId, uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	DeleteIcon,
	ErrorLine,
	InputRow,
	type MakeProps,
	RowHeading,
	RowList,
	RowNote,
	type ThingSettingsProps,
	useAction,
	useMakeState,
	useMessages,
	useOverriddenStart,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactElement, type ReactNode, useId, useState } from "react";
import { type Approvers, approversOf, GuardKind, type GuardSettings, type Tally } from "../contract.ts";
import { messages } from "../messages.ts";
import { withAction, withoutRule, withRule } from "./changes.ts";
import styles from "./guard.module.css";
import { monthOf } from "./passes.ts";
import { ACTIONS, type Action, GROUPS } from "./rules.ts";
import { actionOf, commandVerdict, nameOf } from "./verdict.ts";

export const SETTINGS_READ = ["settings", "tallies"] as const;

const GROUP_TITLES = {
	git: "groupGit",
	system: "groupSystem",
	network: "groupNetwork",
	secrets: "groupSecrets",
} as const satisfies Record<keyof typeof GROUPS, string>;

interface Editing {
	setAction(rule: string, action: Action): void;
	setApprovers(approvers: Approvers): void;
	addRule(name: string, pattern: string): void;
	removeRule(rule: string): void;
}

/** How many answers a month make Off worth a thought. */
const ENOUGH = 5;

interface RulesProps {
	readonly settings: GuardSettings;
	readonly tallies?: readonly Tally[];
	/** None: only shown. */
	readonly editing: Editing | undefined;
}

function Rules({ settings, tallies = [], editing }: RulesProps): ReactNode {
	const { t } = useMessages(messages);
	const month = monthOf(epochNow());

	const hintOf = (rule: string): string | undefined => {
		const tally = tallies.find((row) => row.rule === rule && row.month === month);
		const settled = tally !== undefined && tally.allowed >= ENOUGH && tally.allowed === tally.asked;

		return settled && actionOf(settings, rule) === "ask" ? t("allowedAll", tally.allowed) : undefined;
	};

	const row = (rule: string, label: string, pattern: string, remove?: ReactNode): ReactElement => (
		<RuleRow
			action={actionOf(settings, rule)}
			hint={hintOf(rule)}
			key={rule}
			label={label}
			onAction={
				editing === undefined
					? undefined
					: (action) => {
							editing.setAction(rule, action);
						}
			}
			pattern={pattern}
			remove={remove}
			rule={rule}
		/>
	);

	return (
		<div className={styles["settings"]} data-guard-settings="">
			<RowNote>{t("intro")}</RowNote>
			<TryCommand settings={settings} />
			<section>
				<RowHeading>{t("approvals")}</RowHeading>
				<ul className={styles["rules"]}>
					<li className={styles["rule"]} data-guard-approvers="">
						<div className={styles["ruleText"]}>
							<span>{t("approvers")}</span>
							<span className={styles["hint"]}>{t("approversNote")}</span>
						</div>
						<SegmentedControl.Root<Approvers>
							aria-label={t("approvers")}
							density="compact"
							disabled={editing === undefined}
							onValueChange={([next]) => {
								if (next !== undefined) {
									editing?.setApprovers(next);
								}
							}}
							value={[approversOf(settings)]}
						>
							{(["participant", "editor"] as const).map((value) => (
								<SegmentedControl.Item data-guard-approver={value} key={value} value={value}>
									{t(value)}
								</SegmentedControl.Item>
							))}
						</SegmentedControl.Root>
					</li>
				</ul>
			</section>
			{Object.entries(GROUPS).map(([group, rules]) => (
				<section key={group}>
					<RowHeading>{t(GROUP_TITLES[group as keyof typeof GROUPS])}</RowHeading>
					<ul className={styles["rules"]}>
						{rules.map((rule) =>
							row(rule, t(rule === "secretFiles" ? "secretFilesSetting" : rule), t(`${rule}Hint`)),
						)}
					</ul>
				</section>
			))}
			{settings.custom.length === 0 ? null : (
				<section>
					<RowHeading>{t("groupCustom")}</RowHeading>
					<ul className={styles["rules"]}>
						{settings.custom.map(({ id, name, pattern }) =>
							row(
								id,
								name,
								pattern,
								editing === undefined ? undefined : (
									<IconButton
										aria-label={t("remove", name)}
										data-guard-remove={id}
										density="compact"
										hierarchy="tertiary"
										onClick={() => {
											editing.removeRule(id);
										}}
									>
										<DeleteIcon />
									</IconButton>
								),
							),
						)}
					</ul>
				</section>
			)}
			{editing === undefined ? null : (
				<AddRule
					onAdd={(name, pattern) => {
						editing.addRule(name, pattern);
					}}
				/>
			)}
		</div>
	);
}

interface RuleRowProps {
	readonly rule: string;
	readonly label: string;
	readonly pattern: string;
	readonly hint: string | undefined;
	readonly action: Action;
	readonly onAction: ((action: Action) => void) | undefined;
	readonly remove: ReactNode;
}

function RuleRow({ rule, label, pattern, hint, action, onAction, remove }: RuleRowProps): ReactNode {
	const { t } = useMessages(messages);

	return (
		<li className={styles["rule"]} data-guard-rule={rule}>
			<div className={styles["ruleText"]}>
				<span>{label}</span>
				<code>{pattern}</code>
				{hint === undefined ? null : <span className={styles["consider"]}>{hint}</span>}
			</div>
			{remove}
			<SegmentedControl.Root<Action>
				aria-label={t("actionOf", label)}
				density="compact"
				disabled={onAction === undefined}
				onValueChange={([next]) => {
					if (next !== undefined) {
						onAction?.(next);
					}
				}}
				value={[action]}
			>
				{ACTIONS.map((value) => (
					<SegmentedControl.Item data-guard-action={value} key={value} value={value}>
						{t(value)}
					</SegmentedControl.Item>
				))}
			</SegmentedControl.Root>
		</li>
	);
}

function TryCommand({ settings }: Pick<RulesProps, "settings">): ReactNode {
	const { t } = useMessages(messages);
	const [command, setCommand] = useState("");
	const id = useId();
	const { action, findings } = commandVerdict(command, settings);
	const names = findings.map(({ rule }) => nameOf(settings, rule)).join(", ");

	const verdict =
		action === "allow" ? (
			t("tryRuns")
		) : (
			<>
				{t(action === "ask" ? "tryAsks" : "tryBlocks")} <strong>{names}</strong>
			</>
		);

	return (
		<div className={styles["try"]}>
			<label htmlFor={id}>{t("tryCommand")}</label>
			<Input
				autoCapitalize="none"
				autoComplete="off"
				data-guard-try=""
				id={id}
				onValueChange={setCommand}
				placeholder="git push origin +main"
				spellCheck={false}
				value={command}
			/>
			<output className={styles["verdict"]} data-guard-verdict={action} htmlFor={id}>
				{command.trim() === "" ? null : verdict}
			</output>
		</div>
	);
}

function AddRule({ onAdd }: { readonly onAdd: Editing["addRule"] }): ReactNode {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	const [name, setName] = useState("");
	const [pattern, setPattern] = useState("");
	const ready = pattern.trim() !== "";

	if (!open) {
		return (
			<Button
				className={styles["add"]}
				data-guard-add=""
				hierarchy="tertiary"
				iconStart={<AddIcon />}
				onClick={() => {
					setOpen(true);
				}}
			>
				{t("addRule")}
			</Button>
		);
	}

	const close = (): void => {
		setOpen(false);
		setName("");
		setPattern("");
	};

	const add = (): void => {
		if (ready) {
			onAdd((name.trim() === "" ? pattern.trim() : name.trim()).slice(0, 80), pattern.trim());
			close();
		}
	};

	return (
		<div className={styles["note"]}>
			<RowList>
				<InputRow
					autoFocus
					data={{ "data-guard-pattern": "" }}
					description={t("rulePatternNote")}
					label={t("rulePattern")}
					onChange={setPattern}
					onSubmit={add}
					placeholder={t("rulePatternEmpty")}
					value={pattern}
				/>
				<InputRow
					data={{ "data-guard-name": "" }}
					label={t("ruleName")}
					onChange={setName}
					onSubmit={add}
					placeholder={t("ruleNameEmpty")}
					value={name}
				/>
			</RowList>
			<div className={styles["actions"]}>
				<Button hierarchy="tertiary" onClick={close}>
					{t("cancel")}
				</Button>
				<Button data-guard-add-confirm="" disabled={!ready} onClick={add}>
					{t("add")}
				</Button>
			</div>
		</div>
	);
}

/** The rules in Settings, each change written at once. */
export function GuardSettingsPart({
	held,
	readOnly,
}: ThingSettingsProps<typeof GuardKind, typeof SETTINGS_READ>): ReactNode {
	const action = useAction(held);
	const edit = readOnly ? undefined : held.can.edit;

	const editing: Editing | undefined =
		edit === undefined
			? undefined
			: {
					setAction: (rule, next) => {
						void action.run(async (ctx) => edit.setAction({ rule, action: next }, ctx));
					},
					setApprovers: (approvers) => {
						void action.run(async (ctx) => edit.setApprovers({ approvers }, ctx));
					},
					addRule: (name, pattern) => {
						void action.run(async (ctx) => edit.addRule({ name, pattern }, ctx));
					},
					removeRule: (rule) => {
						void action.run(async (ctx) => edit.removeRule({ rule }, ctx));
					},
				};

	return (
		<>
			<Rules editing={editing} settings={held.data.settings} tallies={held.data.tallies} />
			<ErrorLine text={action.error} />
		</>
	);
}

const FIRST: GuardSettings = { actions: [], custom: [] };

type GuardMakeProps = MakeProps<{ settings?: GuardSettings }>;

/** The rules of a new Guard, starting from the one it replaces here. */
export function GuardMake({ overrides, ...props }: GuardMakeProps): ReactNode {
	return overrides === undefined ? (
		<MakeForm {...props} start={FIRST} />
	) : (
		<FromOverridden {...props} thing={overrides} />
	);
}

function FromOverridden({ thing, ...props }: GuardMakeProps & { readonly thing: ThingId }): ReactNode {
	const { start } = useOverriddenStart(
		GuardKind,
		props.workspace,
		thing,
		["settings"],
		({ settings }): GuardSettings => settings,
		FIRST,
	);

	return start === undefined ? null : <MakeForm {...props} start={start} />;
}

function MakeForm({ blocked, onState, start }: GuardMakeProps & { readonly start: GuardSettings }): ReactNode {
	const [settings, setSettings] = useState(start);

	useMakeState(onState, () => ({ kind: "ready", input: { settings } }), [settings]);

	const editing: Editing = {
		setAction: (rule, action) => {
			setSettings(withAction(settings, rule, action));
		},
		setApprovers: (approvers) => {
			setSettings({ ...settings, approvers });
		},
		addRule: (name, pattern) => {
			setSettings(withRule(settings, uuidv7(), name, pattern));
		},
		removeRule: (rule) => {
			setSettings(withoutRule(settings, rule));
		},
	};

	return <Rules editing={blocked ? undefined : editing} settings={settings} />;
}
