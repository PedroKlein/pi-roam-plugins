// A mockup in the conversation: a card with its screens small, which opens the large view.
import { Button } from "@earendil-works/elanor-react";
import { useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { type MockupId, MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { sizeOn } from "./drawn.ts";
import { MockupIcon } from "./icons.tsx";
import { LargeView, largeRoute } from "./large.tsx";
import styles from "./mockup-card.module.css";
import { ScreenFrame } from "./screen-frame.tsx";
import { toldBy } from "./told.ts";

const READ = ["name", "screens", "style", "cards"] as const;
const SHOWN = 3;
const HEIGHT = 150;

export function MockupCard({ call }: { readonly call: ItemCall }): ReactNode {
	const told = toldBy(call);

	return told === undefined ? null : <Card {...told} session={call.session} />;
}

function Card({
	session,
	mockup,
	round,
	card,
}: {
	readonly session: ItemCall["session"];
	readonly mockup: MockupId;
	readonly round: number;
	readonly card?: string;
}): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(MockupKind, session, mockup, READ);

	if (hold.kind !== "ready") {
		return null;
	}

	const { name, screens, cards } = hold.held.data;
	const newest = cards.find((each) => each.round === round);

	if (newest !== undefined && newest.card !== card) {
		return null;
	}

	const drawn = screens.filter((screen) => screen.round === round);
	const shown = round > 1 && drawn.length > 0 ? drawn : screens;

	const open = (): void => {
		openModalRoute(LargeView, largeRoute.format({ workspace: session, mockup }));
	};

	return (
		<div className={styles["card"]} data-mockup-card={mockup}>
			<div className={styles["head"]}>
				<MockupIcon />
				<div className={styles["words"]}>
					<strong>{name}</strong>
					<span>{t(shown === drawn && round > 1 ? "screensDrawn" : "screens", shown.length)}</span>
				</div>
				<Button hierarchy="primary" onClick={open}>
					{t("open")}
				</Button>
			</div>
			{shown.length === 0 ? null : (
				<button aria-label={t("openMockup", name)} className={styles["row"]} onClick={open} type="button">
					{shown.slice(0, SHOWN).map((screen) => {
						const { w, h } = sizeOn(screen, "session");
						const k = HEIGHT / h;

						return (
							<span className={styles["paper"]} key={screen.id} style={{ width: w * k, height: HEIGHT }}>
								<span style={{ width: w, height: h, transform: `scale(${String(k)})` }}>
									<ScreenFrame
										held={hold.held}
										screen={screen}
										stage="session"
										title={screen.title}
										version={screen.version}
									/>
								</span>
							</span>
						);
					})}
				</button>
			)}
		</div>
	);
}
