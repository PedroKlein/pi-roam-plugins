// Someone's question from a comment, in the Inbox of the one it is for: what it is about, the thread, and a place to
// answer. The answer is a reply in the thread.
import { Button, TextArea } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	type RequestFormProps,
	useAction,
	useHeld,
	useMessages,
	usePageSlot,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId } from "react";
import { messages } from "../messages.ts";
import { Talk } from "../share/contract.ts";
import { ArtifactKinds, type Room, TALK_READ } from "../share/web.tsx";
import styles from "./asked-form.module.css";
import { OpenAt } from "./open-at.ts";
import { usePeople } from "./people.tsx";
import { Said } from "./thread.tsx";

type Props = RequestFormProps<
	{ readonly kind: string; readonly artifact: ThingId; readonly comment: string; readonly text: string },
	{ readonly text: string }
>;

export function AskedForm(props: Props): ReactNode {
	const { input, workspace, canAnswer, refreshing } = props;
	const talk = useHeld(Talk, { workspace, artifact: input.artifact }, TALK_READ);

	return (!canAnswer && !refreshing) || talk.kind !== "ready" ? null : <Question {...props} talk={talk.held} />;
}

function Question(props: Props & { readonly talk: Room["talk"] }): ReactNode {
	const { talk, input, workspace, request, compact } = props;
	const { t } = useMessages(messages);
	const people = usePeople(talk, workspace);
	const action = useAction(talk);
	const field = useId();
	const [, setOpenAt] = usePageSlot(OpenAt);
	const kinds = useRegistry(ArtifactKinds);
	const { artifact, comment } = input;
	const kind = kinds?.find((each) => each.kind === input.kind);
	const line = talk.data.comments.find(({ id }) => id === comment);
	const { join } = talk.can;
	const text = props.draft?.text ?? "";
	const words = text.trim();
	const isPending = action.pending || props.pending;

	if (line === undefined || kind === undefined || !line.asks.some((ask) => ask.request === request)) {
		return isPending ? null : (
			<div className={styles["form"]}>
				<p>{t("notNeeded")}</p>
				<div className={styles["acts"]}>
					<Button hierarchy="secondary" onClick={() => void props.decline()}>
						{t("close")}
					</Button>
				</div>
			</div>
		);
	}

	const answer = (): void => {
		if (join !== undefined && words !== "") {
			void action.run(async (context) => join.reply({ comment, text: words }, context));
		}
	};

	const refuse = (): void => {
		if (join !== undefined) {
			void action.run(async (context) => join.stopWaiting({ comment, request }, context));
		}
	};

	return (
		<kind.About artifact={artifact} line={line} workspace={workspace}>
			{({ name, piece, whole, picture }): ReactNode => (
				<div className={styles["form"]} data-asked="">
					<small>{t("askedAbout", t("partOn", line.part.name || (whole ?? t("whole")), piece), name)}</small>
					<div className={styles["about"]}>
						{compact || picture === undefined ? null : (
							<div aria-hidden="true" className={styles["picture"]}>
								{picture}
							</div>
						)}
						<div className={styles["said"]}>
							<Said held={talk} line={line} people={people} />
						</div>
					</div>
					<label htmlFor={field}>{t("yourAnswer")}</label>
					<TextArea
						disabled={isPending}
						id={field}
						maxLength={4000}
						onValueChange={(next) => {
							props.setDraft({ text: next });
						}}
						rows={3}
						value={text}
					/>
					<ErrorLine text={action.error} />
					<div className={styles["acts"]}>
						<Button disabled={words === ""} onClick={answer} pending={isPending}>
							{t("answer")}
						</Button>
						<Button disabled={isPending} hierarchy="secondary" onClick={refuse}>
							{t("noAnswer")}
						</Button>
						<button
							className={styles["open"]}
							onClick={() => {
								setOpenAt({ artifact, comment });
								kind.open(workspace, artifact);
							}}
							type="button"
						>
							{t("openIn", name)}
						</button>
					</div>
				</div>
			)}
		</kind.About>
	);
}
