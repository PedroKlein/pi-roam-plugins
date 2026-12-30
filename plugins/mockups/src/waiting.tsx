// What goes to Pi with the next message. What the person picked is a chip in the message box by itself: it reaches Pi
// through its prompt, so a chip taken out only stops saying so.
import { Composer, type ComposerActions } from "@earendil-works/elanor-react";
import { callerKeyOf, idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { useMe, useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { Fragment, type ReactNode, useEffect } from "react";
import { type MockupId, MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { Handing } from "./handing.tsx";
import { Opening } from "./opening.tsx";

const READ = ["screens", "picks"] as const;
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
					<Picked mockup={mockup} session={session} />
					<Handing mockup={mockup} session={session} />
				</Fragment>
			))}
		</>
	);
}

function Picked({ session, mockup }: { readonly session: SessionId; readonly mockup: MockupId }): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();
	const hold = useThing(MockupKind, session, mockup, READ);

	if (hold.kind !== "ready" || hold.held.can.join === undefined || me === undefined) {
		return null;
	}

	const { screens, picks } = hold.held.data;

	const mine = picks
		.filter(({ by, heard }) => by.key === callerKeyOf(me) && !heard)
		.map(({ screen }) => screens.find(({ id }) => id === screen))
		.map((screen) => screen?.option ?? screen?.title ?? "")
		.join(", ");

	return <InBox label={mine === "" ? "" : t("pickedOption", mine)} mockup={mockup} session={session} />;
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
