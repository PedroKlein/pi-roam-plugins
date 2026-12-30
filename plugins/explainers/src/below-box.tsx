// An explainer made while its session is open opens by itself, once.
import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useCallback, useState } from "react";
import { OpenOnce } from "../artifacts/web.tsx";
import { type ExplainerId, ExplainerKind } from "../contract.ts";
import { openLarge } from "./large.tsx";

const READ = ["pieces"] as const;

export function BelowBox({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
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
	const explainers = useThings(session, { kind: ExplainerKind });

	return main.kind !== "ready" || main.main !== conversation || explainers.kind !== "ready" ? null : (
		<Explainers
			explainers={explainers.rows
				.map((row) => idOf(ExplainerKind, row))
				.filter((explainer) => explainer !== undefined)}
			session={session}
		/>
	);
}

function Explainers({
	session,
	explainers,
}: {
	readonly session: SessionId;
	readonly explainers: readonly ExplainerId[];
}): ReactNode {
	const [before] = useState(() => new Set(explainers));

	return explainers
		.filter((explainer) => !before.has(explainer))
		.map((explainer) => <New explainer={explainer} key={explainer} session={session} />);
}

function New({ session, explainer }: { readonly session: SessionId; readonly explainer: ExplainerId }): ReactNode {
	const hold = useThing(ExplainerKind, session, explainer, READ);

	const open = useCallback(() => {
		openLarge(session, explainer);
	}, [session, explainer]);

	return hold.kind === "ready" ? <OpenOnce isReady={hold.held.data.pieces.length > 0} open={open} /> : null;
}
