// A mockup opens by itself, large, once its first screen is there: only one made while the person had the session open.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useState } from "react";
import { OpenOnce } from "../artifacts/web.tsx";
import { type MockupId, MockupKind } from "../contract.ts";
import { openLarge } from "./large.tsx";

const READ = ["screens"] as const;

export function Opening({
	session,
	mockups,
}: {
	readonly session: SessionId;
	readonly mockups: readonly MockupId[];
}): ReactNode {
	const [before] = useState(() => new Set(mockups));

	return mockups
		.filter((mockup) => !before.has(mockup))
		.map((mockup) => <OnceDrawn key={mockup} mockup={mockup} session={session} />);
}

function OnceDrawn({ session, mockup }: { readonly session: SessionId; readonly mockup: MockupId }): ReactNode {
	const hold = useThing(MockupKind, session, mockup, READ);

	const open = useCallback(() => {
		openLarge(session, mockup);
	}, [session, mockup]);

	return <OpenOnce isReady={hold.kind === "ready" && hold.held.data.screens.length > 0} open={open} />;
}
