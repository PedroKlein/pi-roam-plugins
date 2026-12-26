// The way to the todo list: a row under Search in the coding app's sidebar, and a command.
import { ButtonLink } from "@earendil-works/elanor-react";
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { type Command, command, pageHold, TaskAltIcon, useCommand, useMessages } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { modalRouteView, openModalRoute, useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import styles from "./todo.module.css";
import { TodoModalRoute, TodoPage } from "./todo-page.tsx";
import { useTodos } from "./todos-here.ts";

const OpenTodo: Command = {
	id: adhdPlugin.id("open-todo"),
	title: messages.message("openTodo"),
	icon: TaskAltIcon,
};

/** Puts the todo list on the page, with its row and its command. */
export function todoList(self: FacetSelf): void {
	modalRouteView(self, { id: TodoModalRoute, component: TodoPage });
	self.contribute(CodingRailSections, [{ slot: "header", part: adhdPlugin.id("todo"), order: 3, component: TodoRow }]);
	command(self, OpenTodo);
	pageHold(self, TodoCommand);
}

function TodoCommand(): null {
	useCommand(OpenTodo, () => {
		openModalRoute(TodoModalRoute);
	});

	return null;
}

function TodoRow(): ReactNode {
	const { t } = useMessages(messages);
	const href = useModalRouteHref();
	const here = useTodos();

	if (here === undefined) {
		return null;
	}

	const count = here.next.length + (here.now === undefined ? 0 : 1);

	return (
		<ButtonLink
			className={styles["rail"]}
			data-todo-row=""
			hierarchy="tertiary"
			href={href(TodoModalRoute)}
			iconStart={<TaskAltIcon />}
		>
			<span>{t("todo")}</span>
			{count === 0 ? null : <span className={styles["railCount"]}>{count}</span>}
		</ButtonLink>
	);
}
