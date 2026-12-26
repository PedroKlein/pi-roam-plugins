// The plan beside the chat, live: what is under way, what waits for the person, what comes next and what came out. A
// plan shared by sessions shows the same steps, each with the session that took it.
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import { sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	type ThingViewProps,
	useAction,
	useHost,
	useLinks,
	usePopup,
	useWatch,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { PlanId, PlanKind, Step } from "../contract.ts";
import { type HeldPlan, type PLAN_READ, send, skipped } from "./acts.ts";
import styles from "./plan.module.css";
import { StepRow } from "./step-row.tsx";
import { freeSteps, isClosed } from "./steps.ts";
import { useWords } from "./words.ts";

export function PlanPane({ workspace, thing, held }: ThingViewProps<typeof PlanKind, typeof PLAN_READ>): ReactNode {
	const t = useWords();
	const place = useWorkspace(workspace, ["info"]);
	const { name, steps } = held.data;

	if (place.kind !== "ready") {
		return null;
	}

	const session = place.held.data.info.kind === SessionWorkspace.name ? sessionOf(workspace) : undefined;
	const free = freeSteps(steps);
	const closed = steps.filter(isClosed);
	const yours = free.filter((step) => step.yours);
	const waiting = steps.filter((step) => step.status === "todo" && !free.includes(step));
	const ready = free.filter((step) => !step.yours);
	const row = (step: Step) => <StepRow held={held} key={step.id} session={session} step={step} />;

	return (
		<div className={styles["pane"]} data-plan={thing}>
			<header className={styles["head"]}>
				<div className={styles["titleLine"]}>
					<h2>{name}</h2>
					<PlanMenu held={held} />
				</div>
				<Bar steps={steps} />
				<span className={styles["quiet"]}>{t("doneOf", closed.length, steps.length)}</span>
			</header>
			<Group title={t("now")}>
				{steps.filter((step) => step.status === "doing" || step.status === "stuck").map(row)}
			</Group>
			<Group title={t("yourStep")}>{yours.map(row)}</Group>
			{session === undefined ? (
				<>
					<Group title={t("freeToTake")}>
						{ready.map((step) => (
							<StepRow
								held={held}
								key={step.id}
								offer={<StartSession at={workspace} plan={thing} step={step} title={name} />}
								session={undefined}
								step={step}
							/>
						))}
					</Group>
					<Group folded title={t("waiting")}>
						{waiting.map(row)}
					</Group>
				</>
			) : (
				<Group title={t("next")}>
					{steps.filter((step) => ready.includes(step) || waiting.includes(step)).map(row)}
				</Group>
			)}
			<Group folded={closed.length > FOLD_FROM} title={t("done")}>
				{closed.map(row)}
			</Group>
			{held.can.edit === undefined ? null : <AddStep held={held} />}
		</div>
	);
}

const FOLD_FROM = 8;

function Group({
	title,
	folded = false,
	children,
}: {
	readonly title: string;
	readonly folded?: boolean;
	readonly children: readonly ReactNode[];
}): ReactNode {
	if (children.length === 0) {
		return null;
	}

	const list = <ul className={styles["steps"]}>{children}</ul>;

	return folded ? (
		<details className={styles["group"]}>
			<summary className={styles["groupTitle"]}>{`${title} (${String(children.length)})`}</summary>
			{list}
		</details>
	) : (
		<section className={styles["group"]}>
			<h3 className={styles["groupTitle"]}>{title}</h3>
			{list}
		</section>
	);
}

function Bar({ steps }: { readonly steps: readonly Step[] }): ReactNode {
	const closed = steps.filter(isClosed).length;

	return (
		<div aria-hidden="true" className={styles["bar"]} data-dense={steps.length > 30}>
			{steps.map(({ id }, index) => (
				<span data-done={index < closed} key={id} />
			))}
		</div>
	);
}

function PlanMenu({ held }: { readonly held: HeldPlan }): ReactNode {
	const t = useWords();
	const popup = usePopup();
	const host = useHost();
	const action = useAction(held);
	const edit = held.can.edit;
	const open = held.data.steps.filter((step) => !isClosed(step));

	if (edit === undefined || open.length === 0) {
		return null;
	}

	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<IconButton aria-label={t("planMenu")} hierarchy="tertiary">
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							<Menu.Item onClick={() => void action.run(async (context) => skipped(edit, open, host, context))}>
								{t("endPlan")}
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</>
	);
}

function AddStep({ held }: { readonly held: HeldPlan }): ReactNode {
	const t = useWords();
	const [title, setTitle] = useState<string>();
	const action = useAction(held);

	if (title === undefined) {
		return (
			<Button
				className={styles["add"]}
				data-plan-add=""
				hierarchy="tertiary"
				iconStart={<AddIcon />}
				onClick={() => {
					setTitle("");
				}}
			>
				{t("addStep")}
			</Button>
		);
	}

	const add = async () => {
		const step = { id: newId(title, held.data.steps), title: title.trim() };
		const { kind } = await action.run(async (context) => held.can.edit?.change({ add: [step] }, context));

		if (kind === "done") {
			setTitle(undefined);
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
			<Input aria-label={t("newStep")} autoFocus maxLength={200} onValueChange={setTitle} value={title} />
			<Button disabled={title.trim() === ""} pending={action.pending} type="submit">
				{t("add")}
			</Button>
			<Button
				hierarchy="tertiary"
				onClick={() => {
					setTitle(undefined);
				}}
			>
				{t("cancel")}
			</Button>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</form>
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

interface StartProps {
	readonly at: WorkspaceId;
	readonly plan: PlanId;
	readonly title: string;
	readonly step: Step;
}

/** Makes a session for a free step of a shared plan and tells its agent to take it. */
function StartSession({ at, plan, title, step }: StartProps): ReactNode {
	const t = useWords();
	const place = useWorkspace(at, []);
	const can = place.kind === "ready" ? place.held.can : undefined;
	const makes = useWatch(can?.present?.makes);
	const action = useAction();
	const host = useHost();
	const links = useLinks();
	const make = can?.make;

	if (make === undefined || makes?.includes(SessionWorkspace.name) !== true) {
		return null;
	}

	const start = async () => {
		const made = await action.run(async (context) => {
			const { workspace } = await make.makeWorkspace(
				{ kind: SessionWorkspace.name, name: step.title.slice(0, 120), input: {} },
				context,
			);

			const session = sessionOf(workspace);

			await send(
				host,
				{ session, conversation: ROOT_MAIN },
				t("startMessage", step.title, step.id, title, plan),
				context,
			);

			return workspace;
		});

		if (made.kind === "done") {
			links.open({ kind: "workspace", workspace: made.value });
		}
	};

	return (
		<>
			<Button
				data-plan-start={step.id}
				density="compact"
				hierarchy="tertiary"
				onClick={() => void start()}
				pending={action.pending}
			>
				{t("startSession")}
			</Button>
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
		</>
	);
}
