// What was built beside its mockup: both pictures with a number on each part that differs, and what differs in words.
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Style } from "../artifacts/looks.ts";
import type { Check, Difference, Screen } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./built-page.module.css";
import { type HeldMockup, ScreenFrame } from "./screen-frame.tsx";

const GAP = 40;
const HIGHEST = 620;

/** How the screens of a mockup compare with what was built, one at a time. */
export function BuiltPage({ held, style }: { readonly held: HeldMockup; readonly style: Style }): ReactNode {
	const { t } = useMessages(messages);
	const { checks, screens } = held.data;
	const [chosen, setChosen] = useState<string>();
	const [isOnTop, setOnTop] = useState(false);

	const all = checks
		.flatMap((check) => {
			const screen = screens.find(({ id }) => id === check.screen);

			return screen === undefined ? [] : [{ check, screen }];
		})
		.toSorted((a, b) => b.check.at - a.check.at);

	const shown = all.find(({ screen }) => screen.id === chosen) ?? all[0];

	if (shown === undefined) {
		return null;
	}

	const { check, screen } = shown;

	return (
		<div className={styles["page"]} data-built={screen.id}>
			<header className={styles["head"]}>
				<h2>
					{check.differences.length === 0
						? t("allSame", check.parts)
						: t("someDiffer", check.differences.length, check.parts)}
				</h2>
				<div className={styles["choices"]}>
					{[false, true].map((each) => (
						<button
							aria-pressed={each === isOnTop}
							key={String(each)}
							onClick={() => {
								setOnTop(each);
							}}
							type="button"
						>
							{t(each ? "onTop" : "sideBySide")}
						</button>
					))}
				</div>
			</header>
			{all.length < 2 ? null : (
				<div className={styles["choices"]}>
					{all.map(({ screen: { id, title }, check: { differences } }) => (
						<button
							aria-pressed={id === screen.id}
							key={id}
							onClick={() => {
								setChosen(id);
							}}
							type="button"
						>
							{title}
							{differences.length === 0 ? "" : ` (${String(differences.length)})`}
						</button>
					))}
				</div>
			)}
			{check.version < screen.version ? <p>{t("checkedBefore")}</p> : null}
			<Pictures
				check={check}
				held={held}
				style={style}
				isOnTop={isOnTop}
				key={`${screen.id} ${String(check.at)}`}
				screen={screen}
			/>
			{check.differences.length === 0 ? null : <Table differences={check.differences} />}
		</div>
	);
}

function Pictures({
	held,
	style,
	check,
	screen,
	isOnTop,
}: {
	readonly held: HeldMockup;
	readonly style: Style;
	readonly check: Check;
	readonly screen: Screen;
	readonly isOnTop: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const room = useRef<HTMLDivElement>(null);
	const [width, setWidth] = useState(0);
	const [picture, setPicture] = useState<string>();
	const action = useAction(held);

	const load = useEffectEvent(async (): Promise<string | undefined> => {
		const read = held.can.read;

		if (read === undefined) {
			return undefined;
		}

		const loaded = await action.overlap(async (context) => read.picture({ screen: screen.id }, context));

		return loaded.kind === "done" ? loaded.value : undefined;
	});

	useEffect(() => {
		void load().then(setPicture);
		const element = room.current;

		if (element === null) {
			return undefined;
		}

		const watch = new ResizeObserver(() => {
			setWidth(element.clientWidth);
		});

		watch.observe(element);

		return () => {
			watch.disconnect();
		};
	}, []);

	const { width: w, height: h, version } = check;
	const k = Math.min(1, HIGHEST / h, (isOnTop ? width : (width - GAP) / 2) / w);
	const size = { width: w * k, height: h * k };
	const paper = { width: w, height: h, transform: `scale(${String(k)})` };
	const image = picture === undefined ? null : <img alt={t("whatWasBuilt")} src={picture} style={size} />;

	const frame = (
		<div className={styles["paper"]} style={paper}>
			<ScreenFrame
				held={held}
				style={style}
				screen={screen}
				stage="session"
				title={screen.title}
				version={Math.min(version, screen.version)}
			/>
		</div>
	);

	return (
		<div className={styles["pictures"]} ref={room}>
			{isOnTop ? (
				<figure>
					<figcaption>{t("builtOver")}</figcaption>
					<div className={styles["picture"]} data-top="" style={size}>
						{frame}
						{image}
						<Marks differences={check.differences} k={k} />
					</div>
				</figure>
			) : (
				<>
					<figure>
						<figcaption>{t("mockupOf", screen.option ?? screen.title)}</figcaption>
						<div className={styles["picture"]} style={size}>
							{frame}
						</div>
					</figure>
					<figure>
						<figcaption>{t("whatWasBuilt")}</figcaption>
						<div className={styles["picture"]} style={size}>
							{image}
							<Marks differences={check.differences} k={k} />
						</div>
					</figure>
				</>
			)}
		</div>
	);
}

function Marks({ differences, k }: { readonly differences: readonly Difference[]; readonly k: number }): ReactNode {
	return differences.map(({ part, at, drawnAt }, index) => {
		const { x, y, w } = at ?? drawnAt;

		return (
			<span
				className={styles["mark"]}
				data-gone={at === undefined || undefined}
				key={`${part} ${String(x)} ${String(y)}`}
				style={{ left: (x + w) * k, top: y * k }}
			>
				{index + 1}
			</span>
		);
	});
}

function Table({ differences }: { readonly differences: readonly Difference[] }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<table className={styles["table"]}>
			<thead>
				<tr>
					<th aria-label={t("number")} />
					<th>{t("part")}</th>
					<th>{t("built")}</th>
					<th>{t("mockup")}</th>
				</tr>
			</thead>
			<tbody>
				{differences.map(({ part, built, mockup, drawnAt }, at) => (
					<tr key={`${part} ${String(drawnAt.x)} ${String(drawnAt.y)}`}>
						<td>
							<span className={styles["number"]}>{at + 1}</span>
						</td>
						<th scope="row">{part}</th>
						<td>{built === "" ? t("notThere") : built}</td>
						<td>{mockup}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}
