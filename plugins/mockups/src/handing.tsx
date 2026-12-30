// A page draws Pi Roam's own parts for Pi, which can't: when Pi asks to look at such a screen, one open page of the
// session hands over its drawing.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type Held, useAction, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent } from "react";
import { type MockupId, MockupKind } from "../contract.ts";
import { drawnFrom } from "./drawn.ts";
import { documentOf } from "./dress.ts";
import { dataOf } from "./roam-styles.ts";

const READ = ["name", "asked"] as const;

export function Handing({ session, mockup }: { readonly session: SessionId; readonly mockup: MockupId }): ReactNode {
	const hold = useThing(MockupKind, session, mockup, READ);

	if (hold.kind !== "ready") {
		return null;
	}

	const { name, asked } = hold.held.data;

	return asked.map((screen) => <Hand held={hold.held} key={screen} screen={screen} title={name} />);
}

async function packed(text: string): Promise<string> {
	const zipped = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));

	return (await dataOf(new Response(zipped))).replace(/^[^,]*,/u, "");
}

function Hand({
	held,
	screen,
	title,
}: {
	readonly held: Held<(typeof MockupKind)["contract"], typeof READ>;
	readonly screen: string;
	readonly title: string;
}): null {
	const action = useAction(held);

	const hand = useEffectEvent(async (): Promise<void> => {
		const { read, join } = held.can;

		if (read === undefined || join === undefined) {
			return;
		}

		await action.overlap(async (context) => {
			const { html } = await read.source({ screen }, context);
			const drawn = await drawnFrom(html, "roam", { stage: "session", title });
			const dress = { css: drawn.head, scheme: "light", faults: [] } as const;

			const page = await packed(documentOf(drawn.html, dress, "()=>{}"));

			return join.hand({ screen, drawing: { packed: page, faults: drawn.faults.slice(0, 40) } }, context);
		});
	});

	useEffect(() => {
		void hand();
	}, []);

	return null;
}
