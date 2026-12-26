// The ways from the main chat's message box to the tree: the button beside Send, `/tree` and the command menu.
import { Composer, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { useCommand } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	type ComposerButtonProps,
	type SessionSide,
	type TextSourceProps,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { TreePane } from "../contract.web.ts";
import { OpenTree } from "./commands.ts";
import { BranchIcon } from "./icons.tsx";
import { useWords } from "./words.ts";

const NAME = "tree";
/** What a pick from the `/` list leaves in the box: Roam lets a plugin put words there, not run anything. */
const PICKED = `/${NAME} `;

export function TreeButton({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	const side = useSessionSide();

	return session === undefined || side === undefined ? null : (
		<InSession conversation={conversation} session={session}>
			{(isMain) => (isMain ? <Opener side={side} /> : null)}
		</InSession>
	);
}

interface InSessionProps {
	readonly session: SessionId;
	readonly conversation: ConversationKey | undefined;
	readonly children: (isMain: boolean) => ReactNode;
}

function InSession({ session, conversation, children }: InSessionProps): ReactNode {
	const main = useMainConversation(session);

	return children(main.kind === "ready" && main.main === conversation);
}

function Opener({ side }: { readonly side: SessionSide }): ReactNode {
	const t = useWords();
	const actions = Composer.useActions();
	const picked = Composer.useValue((value) => value.length === 1 && value[0] === PICKED);

	const open = () => {
		side.open(TreePane);
	};

	useCommand(OpenTree, open);

	useEffect(() => {
		if (picked) {
			actions.insert("", { at: { start: 0, end: PICKED.length } });
			side.open(TreePane);
		}
	}, [picked, actions, side]);

	return (
		<IconButton
			aria-label={t("openTree")}
			data-tree-open=""
			hierarchy="tertiary"
			onClick={open}
			title={t("openTree")}
		>
			<BranchIcon />
		</IconButton>
	);
}

export function TreeSource({ query, where: { session, conversation }, report }: TextSourceProps): ReactNode {
	const side = useSessionSide();

	return session === undefined || side === undefined ? (
		<Slash offered={false} query={query} report={report} />
	) : (
		<InSession conversation={conversation} session={session}>
			{(isMain) => <Slash offered={isMain} query={query} report={report} />}
		</InSession>
	);
}

interface SlashProps extends Pick<TextSourceProps, "query" | "report"> {
	readonly offered: boolean;
}

function Slash({ query, report, offered }: SlashProps): ReactNode {
	const hint = useWords()("openTree");

	useEffect(() => {
		const score = rankLabel(query, NAME);
		const items = offered && score > 0 ? [{ key: NAME, label: NAME, hint, score, insert: PICKED }] : [];
		report({ query, items, done: true });
	}, [query, report, offered, hint]);

	return null;
}
