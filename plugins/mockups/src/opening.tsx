// A mockup opens by itself, large, once its first screen is there: only one made while the person had the session open,
// and never over a message they are writing.
import { Composer } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type MockupId, MockupKind } from "../contract.ts";
import { useBeside } from "./beside.ts";
import { LargeView, largeRoute } from "./large.tsx";

const READ = ["screens"] as const;

export function Opening({
	session,
	mockups,
}: {
	readonly session: SessionId;
	readonly mockups: readonly MockupId[];
}): ReactNode {
	useBeside(session);
	const [before] = useState(() => new Set(mockups));

	return mockups
		.filter((mockup) => !before.has(mockup))
		.map((mockup) => <OnceDrawn key={mockup} mockup={mockup} session={session} />);
}

function OnceDrawn({ session, mockup }: { readonly session: SessionId; readonly mockup: MockupId }): null {
	const actions = Composer.useActions<MentionChip>();
	const isDone = useRef(false);
	const hold = useThing(MockupKind, session, mockup, READ);
	const isDrawn = hold.kind === "ready" && hold.held.data.screens.length > 0;

	useEffect(() => {
		if (!isDrawn || isDone.current) {
			return;
		}

		isDone.current = true;
		const isWriting = actions.getValue().some((part) => !Composer.isChip(part) && part.trim() !== "");

		if (!isWriting && document.visibilityState === "visible") {
			openModalRoute(LargeView, largeRoute.format({ workspace: session, mockup }));
		}
	}, [actions, isDrawn, session, mockup]);

	return null;
}
