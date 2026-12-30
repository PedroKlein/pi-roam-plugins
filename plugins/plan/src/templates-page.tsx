// The templates, over the session they are used in: those that come with Plan, those people saved, and an offer to keep
// the session's own finished plan.
import { Button, IconButton, Input, Modal } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	CloseIcon,
	ErrorLine,
	SheetFrame,
	useAction,
	useHeld,
	useHost,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import { type Template, Templates } from "../contract.ts";
import { send } from "./acts.ts";
import { useOwnPlan } from "./own-plan.ts";
import { SaveTemplate } from "./save-template.tsx";
import { SHIPPED } from "./shipped.ts";
import { isFinished } from "./steps.ts";
import styles from "./templates.module.css";
import { useWords } from "./words.ts";

export function TemplatesPage({ route, close }: ModalRouteProps<SessionId>): ReactNode {
	const t = useWords();
	const { ref } = useOverlayCommandScope();
	const all = <All close={close} session={route.value} />;

	if (useNarrowViewport()) {
		return (
			<SheetFrame onClose={close} title={t("planTemplates")}>
				{all}
			</SheetFrame>
		);
	}

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport>
					<Modal.Popup className={styles["over"]} ref={ref}>
						<header className={styles["head"]}>
							<Modal.Title>{t("planTemplates")}</Modal.Title>
							<Modal.Close render={<IconButton aria-label={t("close")} hierarchy="tertiary" />}>
								<CloseIcon />
							</Modal.Close>
						</header>
						{all}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

interface AllProps {
	readonly session: SessionId;
	readonly close: () => void;
}

function All({ session, close }: AllProps): ReactNode {
	const t = useWords();
	const hold = useHeld(Templates, {}, ["kept"]);
	const own = useOwnPlan(session, ["name", "steps"]);
	const action = useAction();
	const [used, setUsed] = useState<string>();
	const start = useStart(session);

	if (hold.kind !== "ready") {
		return null;
	}

	const { data, plain } = hold.held;

	const row = (id: string, template: Template, remove?: () => void) => (
		<Row
			isUsed={used === id}
			key={id}
			remove={remove}
			start={
				start === undefined
					? undefined
					: async (about) => {
							const sent = await action.run(async (context) => start(template.title, about, context));

							if (sent.kind === "done") {
								close();
							}
						}
			}
			template={template}
			use={() => {
				setUsed(id);
			}}
		/>
	);

	return (
		<div className={styles["page"]} data-plan-templates="">
			<p className={styles["quiet"]}>{t("templatesAbout")}</p>
			<section>
				<h3>{t("comeWithPlan")}</h3>
				<ul>{SHIPPED.map(({ id, template }) => row(id, template))}</ul>
			</section>
			{data.kept.length === 0 ? null : (
				<section>
					<h3>{t("savedHere")}</h3>
					<p className={styles["quiet"]}>{t("savedAbout")}</p>
					<ul>
						{data.kept.map(({ id, template, mine }) =>
							row(
								id,
								template,
								mine
									? () => {
											void action.run(async (context) => plain.remove({ id }, context));
										}
									: undefined,
							),
						)}
					</ul>
				</section>
			)}
			{action.error === undefined ? null : <ErrorLine text={action.error} />}
			{own !== undefined && isFinished(own.held.data.steps) ? (
				<SaveTemplate steps={own.held.data.steps} title={own.held.data.name} />
			) : null}
		</div>
	);
}

/** Asks the session's main agent to follow a template; `undefined` until it can be asked. */
function useStart(session: SessionId) {
	const t = useWords();
	const host = useHost();
	const main = useMainConversation(session);

	return main.kind === "ready"
		? async (title: string, about: string, context: Parameters<typeof send>[3]) =>
				send(host, { session, conversation: main.main }, t("followMessage", title, about), context)
		: undefined;
}

interface RowProps {
	readonly template: Template;
	readonly isUsed: boolean;
	readonly use: () => void;
	readonly start: ((about: string) => Promise<void>) | undefined;
	readonly remove: (() => void) | undefined;
}

function Row({ template: { title, about, steps }, isUsed, use, start, remove }: RowProps): ReactNode {
	const t = useWords();
	const [text, setText] = useState("");
	const what = text.trim();

	return (
		<li data-plan-template={title}>
			<div className={styles["row"]}>
				<div className={styles["words"]}>
					<b>{title}</b>
					<span className={styles["quiet"]}>{about}</span>
				</div>
				<span className={styles["count"]}>{t("stepCount", steps.length)}</span>
				{remove === undefined ? null : (
					<Button
						aria-label={t("removeIt", title)}
						data-plan-template-remove=""
						density="compact"
						hierarchy="tertiary"
						onClick={remove}
					>
						{t("remove")}
					</Button>
				)}
				{start === undefined ? null : (
					<Button
						aria-expanded={isUsed}
						aria-label={t("useIt", title)}
						data-plan-template-use=""
						density="compact"
						hierarchy="tertiary"
						onClick={use}
					>
						{t("use")}
					</Button>
				)}
			</div>
			{isUsed && start !== undefined ? (
				<form
					className={styles["for"]}
					onSubmit={(event) => {
						event.preventDefault();

						if (what !== "") {
							void start(what);
						}
					}}
				>
					<Input
						aria-label={t("whatFor")}
						autoFocus
						data-plan-template-about=""
						maxLength={2000}
						onValueChange={setText}
						placeholder={`${t("whatFor")} ${t("whatForHint")}`}
						value={text}
					/>
					<Button data-plan-template-start="" disabled={what === ""} type="submit">
						{t("start")}
					</Button>
				</form>
			) : null}
		</li>
	);
}
