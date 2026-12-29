// What goes to Pi with the next message: a chip in the message box, for the comments and what the person picked. The
// words themselves reach Pi through its prompt, so a chip taken out only stops saying so.
import { Composer, type ComposerActions } from "@earendil-works/elanor-react";
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { thingMentionType } from "@earendil-works/pi-roam/v1/mentions";
import { useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { Fragment, type ReactNode, useEffect } from "react";
import { type MockupId, MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { Handing } from "./handing.tsx";
import { Opening } from "./opening.tsx";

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
					<OfMockup mockup={mockup} session={session} />
					<Handing mockup={mockup} session={session} />
				</Fragment>
			))}
		</>
	);
}

function OfMockup({ session, mockup }: { readonly session: SessionId; readonly mockup: MockupId }): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(MockupKind, session, mockup, READ);

	if (hold.kind !== "ready" || hold.held.can.join === undefined) {
		return null;
	}

	const { name, screens, comments, picks, me } = hold.held.data;

	const waiting = comments.filter(
		({ said, resolved, heard }) => !(resolved || heard) && said.at(-1)?.by.agent !== true,
	);

	const others = [
		...new Set(
			waiting
				.map(({ said }) => said[0]?.by)
				.filter((by) => by !== undefined && by.key !== me)
				.map((by) => by?.name ?? ""),
		),
	];

	const last = others.at(-1) ?? "";
	const count = waiting.length;
	const from = others.length < 2 ? last : t("listed", others.slice(0, -1), last);
	const isOthers = waiting.every(({ said }) => said[0]?.by.key !== me);

	const mine = picks
		.filter(({ by, heard }) => by.key === me && !heard)
		.map(({ screen }) => screens.find(({ id }) => id === screen))
		.map((screen) => screen?.option ?? screen?.title ?? "")
		.join(", ");

	const picked = mine === "" ? undefined : t("pickedOption", mine);
	const many = picked === undefined ? t("comments", count, name) : t("someComments", count);
	const some = isOthers ? t("commentsFrom", count, from) : many;
	const said = count === 0 ? undefined : some;
	const label = [picked, said].filter((each) => each !== undefined);

	return <InBox label={label.join(", ")} mockup={mockup} session={session} />;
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
		put(actions, { session, mockup, label });
	}, [actions, session, mockup, label]);

	return null;
}

function put(
	actions: ComposerActions<MentionChip>,
	{ session, mockup, label }: { readonly session: SessionId; readonly mockup: MockupId; readonly label: string },
): void {
	const id = `${PREFIX}${mockup}`;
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

	if (label !== "") {
		const { name: type } = thingMentionType(MockupKind);
		const chip: MentionChip = { kind: "mention", id, label, type, subject: { workspace: session, thing: mockup } };
		actions.insert([chip, " "], { at: at ?? { start: 0, end: 0 } });
	} else if (at !== undefined) {
		actions.insert([], { at });
	}
}
