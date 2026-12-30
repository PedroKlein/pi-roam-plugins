// What only the presenter sees: the slide the others see, what to say, the next one and the time.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronLeftIcon,
	ChevronRightIcon,
	useAction,
	useHeld,
	useMessages,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { useEscape } from "../artifacts/escape.ts";
import type { Style } from "../artifacts/looks.ts";
import { Face, type People } from "../artifacts/web.tsx";
import { type DeckId, DeckKind, Presenter as Presenting } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./dark.module.css";
import { type At, useKeys, useSize } from "./deck.ts";
import { type HeldDeck, Paper } from "./slide-frame.tsx";

const NOTHING = [] as const;
const MINUTES = ["minutes"] as const;
const SIZE = { least: 20, first: 26, most: 38, step: 3 } as const;
/** The next slide beside the one shown. */
const NEXT = 516 / 832;

export function Presenter({
	held,
	workspace,
	deck,
	style,
	isOther,
	people,
	at,
	onStop,
}: {
	readonly held: HeldDeck;
	readonly workspace: WorkspaceId;
	readonly deck: DeckId;
	readonly style: Style;
	readonly isOther: boolean;
	readonly people: People;
	readonly at: At;
	readonly onStop: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const window = useRef<HTMLDialogElement>(null);
	const column = useRef<HTMLDivElement>(null);
	const [size, setSize] = useState<number>(SIZE.first);
	const { name } = held.data;
	const { slides, slide, step } = at;
	const next = slides[at.at + 1];
	const watching = people.here.filter(({ by }) => by.key !== people.me).map(({ by }) => by);
	const { w } = useSize(column);
	const shown = slide?.id;

	const show = useEffectEvent((now: string | null) => {
		const { join } = held.can;

		if (join !== undefined) {
			void action.overlap(async (context) => join.go({ slide: now }, context));
		}
	});

	const isIn = useHeld(Presenting, { workspace, deck }, NOTHING).kind === "ready";
	useEscape(onStop);
	useKeys(step);

	useEffect(() => {
		window.current?.focus();
	}, []);

	useEffect(() => {
		if (isIn && shown !== undefined) {
			show(shown);
		}
	}, [isIn, shown]);

	useEffect(
		() => () => {
			show(null);
		},
		[],
	);

	if (slide === undefined) {
		return null;
	}

	return (
		<dialog aria-label={name} className={styles["window"]} data-presenter={slide.id} open ref={window} tabIndex={-1}>
			<header className={styles["head"]}>
				<strong>{name}</strong>
				<span className={styles["quiet"]}>{t("onlyYou")}</span>
				<span className={styles["space"]} />
				<span className={styles["watching"]}>
					{watching.map((who) => (
						<Face key={who.key} people={people} who={who} />
					))}
					{watching.length === 0
						? t("nobodyWatches")
						: t(
								"watching",
								watching.map((who) => who.name),
							)}
				</span>
				<button onClick={onStop} type="button">
					{t("stop")}
				</button>
			</header>
			<div className={styles["desk"]}>
				<section className={styles["now"]} ref={column}>
					<Paper held={held} isOther={isOther} slide={slide} style={style} width={w} />
					<p style={{ fontSize: size }}>{slide.notes}</p>
				</section>
				<aside className={styles["then"]}>
					<div className={styles["next"]}>
						<p className={styles["quiet"]}>{next === undefined ? t("lastSlide") : t("nextIs", next.title)}</p>
						{next === undefined ? null : (
							<Paper held={held} isOther={isOther} slide={next} style={style} width={Math.round(w * NEXT)} />
						)}
					</div>
					<dl>
						<div>
							<dt>{t("time")}</dt>
							<dd>
								<Clock />
							</dd>
							<Planned deck={deck} workspace={workspace} />
						</div>
						<div>
							<dt>{t("slide")}</dt>
							<dd>
								<strong>{String(at.at + 1)}</strong>
							</dd>
							<dd className={styles["quiet"]}>{t("ofSlides", slides.length)}</dd>
						</div>
					</dl>
					<div className={styles["moves"]}>
						<button
							aria-label={t("previous")}
							disabled={at.at === 0}
							onClick={() => {
								step(-1);
							}}
							type="button"
						>
							<ChevronLeftIcon />
						</button>
						<button
							className={styles["main"]}
							disabled={next === undefined}
							onClick={() => {
								step(1);
							}}
							type="button"
						>
							{t("nextWord")}
							<ChevronRightIcon />
						</button>
						<span className={styles["space"]} />
						<button
							aria-label={t("smallerNotes")}
							className={styles["letter"]}
							onClick={() => {
								setSize(Math.max(SIZE.least, size - SIZE.step));
							}}
							type="button"
						>
							A
						</button>
						<button
							aria-label={t("largerNotes")}
							className={styles["letter"]}
							data-large-letter=""
							onClick={() => {
								setSize(Math.min(SIZE.most, size + SIZE.step));
							}}
							type="button"
						>
							A
						</button>
					</div>
				</aside>
			</div>
		</dialog>
	);
}

/** How long the talk should take, where somebody said so. */
function Planned({ workspace, deck }: { readonly workspace: WorkspaceId; readonly deck: DeckId }): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(DeckKind, workspace, deck, MINUTES);
	const minutes = hold.kind === "ready" ? hold.held.data.minutes : null;

	return minutes === null ? null : <dd className={styles["quiet"]}>{t("ofMinutes", minutes)}</dd>;
}

/** How long one presents already. */
function Clock(): ReactNode {
	const [from] = useState(Date.now);
	const [now, setNow] = useState(from);

	useEffect(() => {
		const timer = setInterval(() => {
			setNow(Date.now());
		}, 500);

		return () => {
			clearInterval(timer);
		};
	}, []);

	const seconds = Math.floor((now - from) / 1000);

	return <strong>{`${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`}</strong>;
}
