// The comments ready for Pi that the message being written doesn't bring, and the way to add them to it.
import { Button, Composer, type ComposerActions } from "@earendil-works/elanor-react";
import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { useHeld, useMessages, useRegistry, useThings } from "@earendil-works/pi-roam/v1/web";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useContext } from "react";
import { createPortal } from "react-dom";
import { messages } from "../messages.ts";
import { CommentsMention, type CommentsSubject, type Line, Talk } from "../share/contract.ts";
import { artifactsPlugin } from "../share/plugin.ts";
import { ArtifactKinds, TALK_READ } from "../share/web.tsx";
import { useBeside } from "./beside.ts";
import { AboveBox } from "./chat.tsx";
import { standingOf, useTicks } from "./standing.tsx";
import styles from "./waiting.module.css";

interface Artifact {
	readonly artifact: ThingId;
	readonly kind: string;
	/** Only where another artifact could be meant. */
	readonly name: string | undefined;
}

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
	const things = useThings(session);
	const kinds = useRegistry(ArtifactKinds) ?? [];
	useBeside(session);

	if (main.kind !== "ready" || main.main !== conversation || things.kind !== "ready") {
		return null;
	}

	const artifacts = things.rows.filter((row) => kinds.some(({ kind }) => kind === row.kind));

	return artifacts.map(({ thing, kind, name }) => (
		<Unsent
			artifact={thing}
			key={thing}
			kind={kind}
			name={artifacts.length === 1 ? undefined : name}
			session={session}
		/>
	));
}

function Unsent({ session, ...of }: Artifact & { readonly session: SessionId }): ReactNode {
	const talk = useHeld(Talk, { workspace: session, artifact: of.artifact }, TALK_READ);

	return talk.kind !== "ready" || talk.held.can.join === undefined ? null : (
		<Left {...of} {...talk.held.data} session={session} />
	);
}

function Left({
	session,
	artifact,
	kind,
	name,
	comments,
	me,
}: Artifact & {
	readonly session: SessionId;
	readonly comments: readonly Line[];
	readonly me: string;
}): ReactNode {
	const { t } = useMessages(messages);
	const above = useContext(AboveBox);
	const actions = Composer.useActions<MentionChip>();
	const { ticked } = useTicks(comments, me);
	const id = `${artifactsPlugin.name}:${artifact}`;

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
		const subject: CommentsSubject = { workspace: session, artifact, kind, comments: all };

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

/** Puts a chip where the one with its id is, or first. */
function put(actions: ComposerActions<MentionChip>, id: string, chip: MentionChip): void {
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

	actions.insert([chip, " "], { at: at ?? { start: 0, end: 0 } });
}
