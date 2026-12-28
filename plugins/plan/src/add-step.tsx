// A step a person adds to the plan, and who does it: the agent, anyone here, or one of the people here.
import { Button, Input } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckIcon,
	ErrorLine,
	KeyboardArrowDownIcon,
	Menu,
	useAction,
	usePeople,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { NewStep, Step, Who } from "../contract.ts";
import type { HeldPlan } from "./acts.ts";
import { useMeHere } from "./me.ts";
import { answerers } from "./people.ts";
import styles from "./plan.module.css";
import { useWords } from "./words.ts";

type Doer = "agent" | "anyone" | Who;

interface AddStepProps {
	readonly held: HeldPlan;
	readonly workspace: WorkspaceId;
}

export function AddStep(props: AddStepProps): ReactNode {
	const t = useWords();
	const [open, setOpen] = useState(false);

	return open ? (
		<AddForm
			{...props}
			onClose={() => {
				setOpen(false);
			}}
		/>
	) : (
		<Button
			className={styles["add"]}
			data-plan-add=""
			hierarchy="tertiary"
			iconStart={<AddIcon />}
			onClick={() => {
				setOpen(true);
			}}
		>
			{t("addStep")}
		</Button>
	);
}

function AddForm({ held, workspace, onClose }: AddStepProps & { readonly onClose: () => void }): ReactNode {
	const t = useWords();
	const [title, setTitle] = useState("");
	const [doer, setDoer] = useState<Doer>("agent");
	const action = useAction(held);
	const field = useId();
	const whom = useId();

	const add = async () => {
		const step = { id: newId(title, held.data.steps), title: title.trim(), ...whoseStep(doer) };
		const { kind } = await action.run(async (context) => held.can.edit?.change({ add: [step] }, context));

		if (kind === "done") {
			onClose();
		}
	};

	return (
		<form
			className={styles["addForm"]}
			onSubmit={(event) => {
				event.preventDefault();
				void add();
			}}
		>
			<h3>{t("addStep")}</h3>
			<label className={styles["quiet"]} htmlFor={field}>
				{t("newStep")}
			</label>
			<Input autoFocus data-plan-title="" id={field} maxLength={200} onValueChange={setTitle} value={title} />
			<span className={styles["quiet"]} id={whom}>
				{t("whoDoes")}
			</span>
			<DoerMenu doer={doer} labelledBy={whom} onChange={setDoer} workspace={workspace} />
			<div className={styles["addActions"]}>
				<Button hierarchy="tertiary" onClick={onClose}>
					{t("cancel")}
				</Button>
				<Button disabled={title.trim() === ""} pending={action.pending} type="submit">
					{t("add")}
				</Button>
			</div>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</form>
	);
}

function whoseStep(doer: Doer): Pick<NewStep, "yours" | "who"> {
	if (typeof doer === "string") {
		return { yours: doer === "anyone" };
	}

	return { who: doer.person };
}

interface DoerMenuProps {
	readonly doer: Doer;
	readonly labelledBy: string;
	readonly onChange: (doer: Doer) => void;
	readonly workspace: WorkspaceId;
}

function DoerMenu({ doer, labelledBy, onChange, workspace }: DoerMenuProps): ReactNode {
	const t = useWords();
	const me = useMeHere();
	const popup = usePopup();
	const shared = usePeople(workspace);
	const value = useId();
	const people = shared.kind === "ready" ? answerers(shared.rows) : [];

	const item = (each: Doer, label: string) => {
		const key = typeof each === "string" ? each : each.person;
		const picked = key === (typeof doer === "string" ? doer : doer.person);

		return (
			<Menu.Item
				data-plan-doer={label}
				endAdornment={picked ? <CheckIcon /> : undefined}
				key={key}
				onClick={() => {
					onChange(each);
				}}
			>
				{label}
			</Menu.Item>
		);
	};

	const named = { agent: t("theAgent"), anyone: t("anyoneHere") };

	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<Button
						aria-labelledby={`${labelledBy} ${value}`}
						className={styles["doer"]}
						data-plan-who=""
						hierarchy="secondary"
						iconEnd={<KeyboardArrowDownIcon />}
					>
						<span id={value}>{typeof doer === "string" ? named[doer] : me.name(doer)}</span>
					</Button>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup>
						{item("agent", named.agent)}
						{item("anyone", named.anyone)}
						{people.length > 1 ? <Menu.Separator /> : null}
						{people.length > 1 ? people.map((person) => item(person, me.name(person))) : null}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** An id an agent can read, from the words of `title`. */
function newId(title: string, steps: readonly Step[]): string {
	const words = title
		.toLowerCase()
		.replaceAll(/[^a-z0-9]+/g, "-")
		.slice(0, 32)
		.replaceAll(/^-+|-+$/g, "");

	const base = words === "" ? "step" : words;
	const taken = new Set(steps.map(({ id }) => id));
	let id = base;

	for (let count = 2; taken.has(id); count++) {
		id = `${base}-${String(count)}`;
	}

	return id;
}
