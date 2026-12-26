// The todo list over whatever page shows: what is being done now, what is next, and what got done this week.
import { Button, Checkbox, IconButton, Input } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckIcon,
	ChevronRightIcon,
	DeleteIcon,
	ErrorLine,
	KeepIcon,
	Menu,
	MoreHorizIcon,
	OpenInNewIcon,
	plugin,
	SheetFrame,
	useAction,
	useLinks,
	useMessages,
	usePopup,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import type { ModalRouteProps } from "@earendil-works/pi-roam/v1/web/kit";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import type { Todo } from "../contract.ts";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import paper from "./notes.module.css";
import { StartSession } from "./start-session.tsx";
import styles from "./todo.module.css";
import { type TodosHere, useTodos } from "./todos-here.ts";

/** Where the todo list shows. */
export const TodoModalRoute = plugin(adhdPlugin.name).modalRoute("todo");

/** The todo list. */
export function TodoPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const here = useTodos();

	return (
		<SheetFrame onClose={close} title={t("todo")}>
			{here === undefined ? null : <Lists here={here} />}
		</SheetFrame>
	);
}

function Lists({ here }: { readonly here: TodosHere }): ReactNode {
	const { t } = useMessages(messages);
	const { now, next, done } = here;

	return (
		<div className={styles["page"]} data-todo-page="">
			<AddTodo here={here} />
			{now === undefined ? null : <Now here={here} key={now.id} todo={now} />}
			{next.length === 0 && now === undefined ? <p className={styles["empty"]}>{t("noTodos")}</p> : null}
			{next.length === 0 ? null : (
				<section>
					<h2>
						{t("nextTodos")} <span>{next.length}</span>
					</h2>
					<ul className={styles["list"]}>
						{next.map((todo) => (
							<Row here={here} key={todo.id} todo={todo} />
						))}
					</ul>
				</section>
			)}
			{done.length === 0 ? null : (
				<details className={styles["done"]}>
					<summary>
						<ChevronRightIcon />
						{t("doneThisWeek")} <span>{done.length}</span>
					</summary>
					<ul className={styles["list"]}>
						{done.map((todo) => (
							<Row here={here} key={todo.id} todo={todo} />
						))}
					</ul>
				</details>
			)}
		</div>
	);
}

function AddTodo({ here }: { readonly here: TodosHere }): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const adding = useAction();

	const add = async () => {
		const done = await adding.run(async (context) =>
			here.send.add({ id: uuidv7(), text: text.trim(), from: null }, context),
		);

		if (done.kind === "done") {
			setText("");
		}
	};

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();
				if (text.trim() !== "") {
					void add();
				}
			}}
		>
			<div className={styles["add"]}>
				<Input
					aria-label={t("addTodo")}
					data-add-todo=""
					maxLength={10_000}
					onValueChange={setText}
					placeholder={t("addTodo")}
					value={text}
				/>
				<IconButton
					aria-label={t("add")}
					disabled={text.trim() === "" || adding.pending}
					hierarchy="tertiary"
					type="submit"
				>
					<AddIcon />
				</IconButton>
			</div>
			<ErrorLine text={adding.error} />
		</form>
	);
}

interface TodoProps {
	readonly here: TodosHere;
	readonly todo: Todo;
}

function Now({ here, todo }: TodoProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const sheet = useSheet();
	const links = useLinks();
	const { from } = todo;

	return (
		<section aria-label={t("now")} className={`${paper["paper"] ?? ""} ${styles["now"] ?? ""}`} data-todo-now="">
			<Tick acting={acting} here={here} todo={todo} />
			<div className={styles["said"]}>
				<b>{t("now")}</b>
				<p>{todo.text}</p>
				<ErrorLine text={acting.error} />
				<span className={styles["acts"]}>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							sheet.open("start");
						}}
					>
						{t("startSession")}
					</Button>
					{from === null ? null : (
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								links.open({ kind: "workspace", workspace: from.session });
							}}
						>
							{t("openSession", from.name)}
						</Button>
					)}
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => void acting.run(async (context) => here.send.focus({ id: null }, context))}
						pending={acting.pending}
					>
						{t("notNow")}
					</Button>
				</span>
			</div>
			{sheet.isOpen("start") ? (
				<StartWith
					close={() => {
						sheet.close();
					}}
					todo={todo}
				/>
			) : null}
		</section>
	);
}

function Row({ here, todo }: TodoProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const { from, doneAt } = todo;

	return (
		<li className={styles["row"]} data-todo={todo.id} data-todo-done={doneAt === null ? undefined : ""}>
			<Tick acting={acting} here={here} todo={todo} />
			<div className={styles["said"]}>
				<p>{todo.text}</p>
				<small>
					{from === null ? null : `${t("fromSession", from.name)} · `}
					<TimeAgo at={doneAt ?? todo.addedAt} />
				</small>
				<ErrorLine text={acting.error} />
			</div>
			<TodoMenu acting={acting} here={here} todo={todo} />
		</li>
	);
}

type Acting = ReturnType<typeof useAction>;

function Tick({ here, todo, acting }: TodoProps & { readonly acting: Acting }): ReactNode {
	const { t } = useMessages(messages);
	const isDone = todo.doneAt !== null;

	return (
		<Checkbox.Root
			aria-label={t("finish", todo.text.slice(0, 80))}
			checked={isDone}
			className={styles["tick"]}
			disabled={acting.pending}
			onCheckedChange={(done) =>
				void acting.run(async (context) => here.send.finish({ id: todo.id, done }, context))
			}
		>
			<CheckIcon />
		</Checkbox.Root>
	);
}

function TodoMenu({ here, todo, acting }: TodoProps & { readonly acting: Acting }): ReactNode {
	const { t } = useMessages(messages);
	const menu = usePopup();
	const sheet = useSheet();
	const links = useLinks();
	const { id, from, doneAt } = todo;

	return (
		<>
			<Menu.Root popup={menu}>
				<Menu.Trigger
					render={
						<IconButton
							aria-label={t("more", todo.text.slice(0, 80))}
							density="compact"
							disabled={acting.pending}
							hierarchy="tertiary"
						>
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							{doneAt === null ? (
								<Menu.Item
									icon={<KeepIcon />}
									onClick={() => void acting.run(async (context) => here.send.focus({ id }, context))}
								>
									{t("makeNow")}
								</Menu.Item>
							) : null}
							<Menu.Item
								icon={<AddIcon />}
								onClick={() => {
									sheet.open("start");
								}}
							>
								{t("startWithIt")}
							</Menu.Item>
							{from === null ? null : (
								<Menu.Item
									icon={<OpenInNewIcon />}
									onClick={() => {
										links.open({ kind: "workspace", workspace: from.session });
									}}
								>
									{t("openSession", from.name)}
								</Menu.Item>
							)}
							<Menu.Item
								icon={<DeleteIcon />}
								onClick={() => void acting.run(async (context) => here.send.remove({ id }, context))}
							>
								{t("remove")}
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{sheet.isOpen("start") ? (
				<StartWith
					close={() => {
						sheet.close();
					}}
					todo={todo}
				/>
			) : null}
		</>
	);
}

function StartWith({ todo, close }: { readonly todo: Todo; readonly close: () => void }): ReactNode {
	return <StartSession first={todo.text} onClose={close} session={todo.from?.session} />;
}
