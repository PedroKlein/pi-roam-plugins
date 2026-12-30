// Which sessions a focus is on: those the person has, and a new one in a place.
import { Button } from "@earendil-works/elanor-react";
import type { SelectionRow, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, ExpandMoreIcon, FolderIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useId, useState } from "react";
import { Most } from "../contract.ts";
import { messages } from "../messages.ts";
import { Choose } from "./choose.tsx";
import styles from "./focus.module.css";
import { idOfRow } from "./focus-here.ts";
import type { PlaceHere } from "./places-here.ts";
import { useNoted } from "./standings.ts";

/** The session a focus makes when it starts. */
export const NEW = "new";

export type Pick = SessionId | typeof NEW;

const OFFERED = 2;
const LISTED = 30;
const CHOICES = [1, 2, 3, 4, 5, 6] as const;

export function Where(props: {
	/** The one to offer before the others. */
	readonly first: SessionId | undefined;
	readonly rows: readonly SelectionRow[];
	readonly places: readonly PlaceHere[];
	readonly picks: readonly Pick[];
	/** Where a new one is made. */
	readonly place: PlaceHere | undefined;
	readonly most: number;
	readonly onPick: (picks: readonly Pick[]) => void;
	readonly onPlace: (place: WorkspaceId) => void;
}): ReactNode {
	const { first, rows, places, picks, place, most, onPick, onPlace } = props;
	const { t } = useMessages(messages);
	const title = useId();
	const noted = useNoted();
	const [offered, setOffered] = useState(() => offer(first, rows.map(idOfRow)));
	const others = rows.filter((row) => !offered.includes(idOfRow(row))).slice(0, LISTED);
	const isFull = picks.length >= most;

	const add = (pick: Pick) => {
		if (most === 1) {
			onPick([pick]);
		} else if (!isFull && !picks.includes(pick)) {
			onPick([...picks, pick]);
		}
	};

	const tick = (pick: Pick) => ({
		isPicked: picks.includes(pick),
		isPossible: !isFull || most === 1 || picks.includes(pick),
		onTick: () => {
			if (picks.includes(pick)) {
				onPick(picks.filter((each) => each !== pick));
			} else {
				add(pick);
			}
		},
	});

	return (
		<fieldset aria-labelledby={title} className={styles["where"]}>
			<div className={styles["whereHead"]}>
				<b id={title}>{t("whereToWork")}</b>
				<span>{t("picked", picks.length)}</span>
				<HowMany most={most} />
			</div>
			<div className={styles["choice"]}>
				<Tick {...tick(NEW)}>
					<span>{t("aNewSession")}</span>
				</Tick>
				{place === undefined ? null : (
					<Choose
						items={places.map((each) => ({ id: each.place, name: each.name }))}
						label={
							<>
								<FolderIcon />
								<span className={styles["placeName"]}>{place.name}</span>
								<ExpandMoreIcon />
							</>
						}
						onChoose={(id) => {
							onPlace(id);
							add(NEW);
						}}
						title={t("inWhichPlace", place.name)}
						trigger={<Button className={styles["choose"]} hierarchy="secondary" />}
					/>
				)}
			</div>
			{offered.map((id) => {
				const row = rows.find((each) => idOfRow(each) === id);

				return row === undefined ? null : (
					<div className={styles["choice"]} data-offered="" key={id}>
						<Tick {...tick(id)}>
							<span>
								{row.name}
								<small>{noted.get(id)?.standing?.wanted}</small>
							</span>
						</Tick>
					</div>
				);
			})}
			{others.length === 0 || (isFull && most > 1) ? null : (
				<Choose
					items={others.map((row) => ({ id: idOfRow(row), name: row.name }))}
					label={t("anotherSession")}
					onChoose={(id) => {
						setOffered([id, ...offered]);
						add(id);
					}}
				/>
			)}
		</fieldset>
	);
}

function Tick(props: {
	readonly isPicked: boolean;
	readonly isPossible: boolean;
	readonly onTick: () => void;
	readonly children: ReactNode;
}): ReactNode {
	const { isPicked, isPossible, onTick, children } = props;

	return (
		<label>
			<input checked={isPicked} disabled={!isPossible} onChange={onTick} type="checkbox" />
			{children}
		</label>
	);
}

function HowMany({ most }: { readonly most: number }): ReactNode {
	const { t } = useMessages(messages);
	const [, set] = usePreference(Most);
	const setting = useAction();

	return (
		<>
			<ErrorLine text={setting.error} />
			<Choose
				items={CHOICES.map((count) => ({ id: count, name: t("upTo", count) }))}
				label={
					<>
						{t("upTo", most)}
						<ExpandMoreIcon />
					</>
				}
				onChoose={(count) => void setting.run(async (context) => set(count, context))}
				title={t("mostAtOnce", most)}
			/>
		</>
	);
}

function offer(first: SessionId | undefined, then: readonly SessionId[]): readonly SessionId[] {
	return [...(first === undefined ? [] : [first]), ...then.filter((each) => each !== first)].slice(0, OFFERED);
}
