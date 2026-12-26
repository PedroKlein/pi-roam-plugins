// An agent's need of a person in the browser, as the conversation shows it: the card that asks, and how it ended.
import { Button, Card, Text } from "@earendil-works/elanor-react";
import { checkValue, type SessionId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, type RequestFormProps, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type EntryRendererProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { JSX } from "react";
import { BrowserView, HandedBack, type HandOffAnswer, type HandOffInput } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./hand-off.module.css";
import { BrowserPane } from "./pane-part.ts";

type FormProps = RequestFormProps<HandOffInput, HandOffAnswer>;

/** The heading of the card and of its row in the Inbox. */
export function HandOffTitle(): JSX.Element {
	const { t } = useMessages(messages);

	return <span className={styles["title"]}>{t("needsYou")}</span>;
}

/** Asks the person to take over; handing back in the Browser pane answers it. */
export function HandOffForm(props: FormProps): JSX.Element | null {
	const { input, session, canAnswer, compact } = props;

	if (!canAnswer || session === undefined) {
		return null;
	}

	return (
		<div className={styles["ask"]} data-browser-asks="" data-compact={compact ? "" : undefined}>
			<Text>{input.reason}</Text>
			<Choices {...props} session={session} />
		</div>
	);
}

function Choices({
	session,
	input: { conversation },
	...form
}: FormProps & { readonly session: SessionId }): JSX.Element {
	const { t } = useMessages(messages);
	const hold = useHeld(BrowserView, { session, conversation }, ["driver"]);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const side = useSessionSide();
	const driving = held?.data.driver?.you === true;

	const openPane = () => {
		side?.open(BrowserPane, conversation);
	};

	return (
		<>
			{driving ? <Text className={styles["quiet"]}>{t("handBackHere")}</Text> : null}
			{side === undefined ? <Text className={styles["quiet"]}>{t("openSession")}</Text> : null}
			{action.error === undefined ? null : <Text role="alert">{action.error}</Text>}
			<div className={styles["choices"]}>
				{side === undefined ? null : (
					<Button
						disabled={held === undefined || action.pending || form.pending}
						onClick={() => {
							openPane();

							if (!driving) {
								void action.run(async (ctx) => held?.plain.take({ asked: form.request }, ctx));
							}
						}}
					>
						{t(driving ? "openPane" : "take")}
					</Button>
				)}
				<Button
					className={styles["plain"]}
					disabled={form.pending}
					hierarchy="secondary"
					onClick={() => void form.decline()}
				>
					{t("cannotNow")}
				</Button>
			</div>
		</>
	);
}

/** How it ended, with the person's note. */
export function HandedBackCard({ entry }: EntryRendererProps<HandedBack>): JSX.Element | null {
	const { t } = useMessages(messages);

	// An entry's data is only typed by its kind, never checked.
	if (checkValue(HandedBack, entry.data) !== undefined) {
		return null;
	}

	const { status, note } = entry.data;

	return (
		<Card className={styles["ended"]} data-browser-ended={status} padded={false}>
			{status === "resolved" ? (
				<>
					<span className={styles["done"]}>
						<CheckIcon />
						{t("handedBack")}
					</span>
					{note === "" ? null : <span className={styles["note"]}>{note}</span>}
				</>
			) : (
				<span className={styles["quiet"]}>{t(status === "declined" ? "notNow" : "nobodyCame")}</span>
			)}
		</Card>
	);
}
