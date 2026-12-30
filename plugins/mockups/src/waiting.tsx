// What goes to Pi with the next message. What the person picked is a chip in the message box by itself: it reaches Pi
// through its prompt, so a chip taken out only stops saying so. Comments go only with a chip that someone added.
import { Button, Composer, type ComposerActions } from "@earendil-works/elanor-react";
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { Fragment, type ReactNode, useContext, useEffect } from "react";
import { createPortal } from "react-dom";
import { CommentsMention, type CommentsSubject, type Line, type MockupId, MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { AboveBox } from "./chat.tsx";
import { Handing } from "./handing.tsx";
import { Opening } from "./opening.tsx";
import { standingOf, useTicks } from "./talk.tsx";
import styles from "./waiting.module.css";

const READ = ["name", "screens", "comments", "picks", "me"] as const;
const PREFIX = "pedroklein.mockups:";

export function Waiting({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<InSession conversation={conversation} session={session} />
	);
}

function InSession({
	session,
	conversation,
}: {
	readonly session: SessionId;
	readonly conversation: string;
}): ReactNode {
	const main = useMainConversation(session);
	const mockups = useThings(session, { kind: MockupKind });

	if (main.kind !== "ready" || main.main !== conversation || mockups.kind !== "ready") {
		return null;
	}

	const ids = mockups.rows.map((row) => idOf(MockupKind, row)).filter((mockup) => mockup !== undefined);

	return (
		<>
			<Opening mockups={ids} session={session} />
			{ids.map((mockup) => (
				<Fragment key={mockup}>
					<OfMockup isOnly={ids.length === 1} mockup={mockup} session={session} />
					<Handing mockup={mockup} session={session} />
				</Fragment>
			))}
		</>
	);
}

function OfMockup({
	session,
	mockup,
	isOnly,
}: {
	readonly session: SessionId;
	readonly mockup: MockupId;
	readonly isOnly: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(MockupKind, session, mockup, READ);

	if (hold.kind !== "ready" || hold.held.can.join === undefined) {
		return null;
	}

	const { name, screens, comments, picks, me } = hold.held.data;

	const mine = picks
		.filter(({ by, heard }) => by.key === me && !heard)
		.map(({ screen }) => screens.find(({ id }) => id === screen))
		.map((screen) => screen?.option ?? screen?.title ?? "")
		.join(", ");

	return (
		<>
			<InBox label={mine === "" ? "" : t("pickedOption", mine)} mockup={mockup} session={session} />
			<Unsent comments={comments} me={me} mockup={mockup} name={isOnly ? undefined : name} session={session} />
		</>
	);
}

/** Says which ticked comments the message being written doesn't bring, and adds them to it. */
function Unsent({
	session,
	mockup,
	name,
	comments,
	me,
}: {
	readonly session: SessionId;
	readonly mockup: MockupId;
	/** Only where another mockup could be meant. */
	readonly name: string | undefined;
	readonly comments: readonly Line[];
	readonly me: string;
}): ReactNode {
	const { t } = useMessages(messages);
	const above = useContext(AboveBox);
	const actions = Composer.useActions<MentionChip>();
	const { ticked } = useTicks(comments, me);
	const id = `${PREFIX}${mockup}:comments`;

	const added = Composer.useValue<MentionChip, string>((value) => {
		const chip = value.find((part) => Composer.isChip(part) && part.id === id);

		return JSON.stringify(typeof chip === "object" ? (chip.subject as CommentsSubject).comments : []);
	});

	const inBox = (JSON.parse(added) as string[]).filter((each) =>
		comments.some((line) => line.id === each && standingOf(line) === "unsent"),
	);

	const left = ticked.filter((each) => !inBox.includes(each));

	if (left.length === 0) {
		return null;
	}

	const add = (): void => {
		const all = [...inBox, ...left];
		const subject: CommentsSubject = { workspace: session, mockup, comments: all };

		put(actions, id, {
			kind: "mention",
			id,
			label: t("someComments", all.length),
			type: CommentsMention.name,
			subject,
		});
	};

	const line = (
		<div className={styles["unsent"]} data-above={above === null ? undefined : ""} data-unsent="">
			<span>{name === undefined ? t("notSent", left.length) : t("notSentOn", left.length, name)}</span>
			<Button hierarchy="secondary" onClick={add}>
				{t("addToMessage")}
			</Button>
		</div>
	);

	return above === null ? line : createPortal(line, above);
}

/** Keeps one chip in the message box; one the person took out comes back only once it says something else. */
function InBox({
	session,
	mockup,
	label,
}: {
	readonly session: SessionId;
	readonly mockup: MockupId;
	readonly label: string;
}): null {
	const actions = Composer.useActions<MentionChip>();

	useEffect(() => {
		const id = `${PREFIX}${mockup}`;
		const { name: type } = thingMentionType(MockupKind);

		put(
			actions,
			id,
			label === ""
				? undefined
				: { kind: "mention", id, label, type, subject: { workspace: session, thing: mockup } },
		);
	}, [actions, session, mockup, label]);

	return null;
}

/** Puts a chip where the one with its id is, or first; takes that one out where there is none to put. */
function put(actions: ComposerActions<MentionChip>, id: string, chip: MentionChip | undefined): void {
	let offset = 0;
	let at: { readonly start: number; readonly end: number } | undefined;

	for (const segment of actions.getValue()) {
		const isChip = Composer.isChip(segment);

		if (isChip && segment.id === id) {
			at = { start: offset, end: offset + 1 };
		} else if (!isChip && at?.end === offset && segment.startsWith(" ")) {
			at = { start: at.start, end: offset + 1 };
		}

		offset += isChip ? 1 : segment.length;
	}

	if (chip !== undefined) {
		actions.insert([chip, " "], { at: at ?? { start: 0, end: 0 } });
	} else if (at !== undefined) {
		actions.insert([], { at });
	}
}
