// Which session a focus is on: one the person has, or a new one in a place.
import { Button } from "@earendil-works/elanor-react";
import type { SelectionRow, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ExpandMoreIcon, FolderIcon, Menu, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { idOfRow } from "./focus-here.ts";
import type { PlaceHere } from "./places-here.ts";
import { useNoted } from "./standings.ts";

const OFFERED = 2;
const LISTED = 30;

export function Where(props: {
	/** The one to offer before the others. */
	readonly first: SessionId | undefined;
	readonly rows: readonly SelectionRow[];
	readonly places: readonly PlaceHere[];
	/** `undefined` for a new one in `place`. */
	readonly session: SessionId | undefined;
	readonly place: PlaceHere | undefined;
	readonly onPick: (session: SessionId | undefined) => void;
	readonly onPlace: (place: WorkspaceId) => void;
}): ReactNode {
	const { first, rows, places, session, place, onPick, onPlace } = props;
	const { t } = useMessages(messages);
	const name = useId();
	const noted = useNoted();
	const [offered, setOffered] = useState(() => offer(first, rows.map(idOfRow)));
	const others = rows.filter((row) => !offered.includes(idOfRow(row))).slice(0, LISTED);

	return (
		<fieldset className={styles["where"]}>
			<legend>{t("whereToWork")}</legend>
			<div className={styles["choice"]}>
				<label>
					<input
						checked={session === undefined}
						disabled={place === undefined}
						name={name}
						onChange={() => {
							onPick(undefined);
						}}
						type="radio"
					/>
					<span>{t("aNewSession")}</span>
				</label>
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
							onPick(undefined);
						}}
						title={t("inWhichPlace", place.name)}
					/>
				)}
			</div>
			{offered.map((id) => {
				const row = rows.find((each) => idOfRow(each) === id);

				return row === undefined ? null : (
					<label className={styles["choice"]} data-offered="" key={id}>
						<input
							checked={session === id}
							name={name}
							onChange={() => {
								onPick(id);
							}}
							type="radio"
						/>
						<span>
							{row.name}
							<small>{noted.get(id)?.standing?.wanted}</small>
						</span>
					</label>
				);
			})}
			{others.length === 0 ? null : (
				<Choose
					items={others.map((row) => ({ id: idOfRow(row), name: row.name }))}
					label={t("anotherSession")}
					onChoose={(id) => {
						setOffered(offer(id, offered));
						onPick(id);
					}}
				/>
			)}
		</fieldset>
	);
}

function offer(first: SessionId | undefined, then: readonly SessionId[]): readonly SessionId[] {
	return [...(first === undefined ? [] : [first]), ...then.filter((each) => each !== first)].slice(0, OFFERED);
}

function Choose<Id extends string>(props: {
	readonly label: ReactNode;
	readonly title?: string;
	readonly items: readonly { readonly id: Id; readonly name: string }[];
	readonly onChoose: (id: Id) => void;
}): ReactNode {
	const { label, title, items, onChoose } = props;
	const menu = usePopup();

	return (
		<Menu.Root popup={menu}>
			<Menu.Trigger
				render={
					<Button
						aria-label={title}
						className={styles["choose"]}
						hierarchy={title === undefined ? "tertiary" : "secondary"}
					/>
				}
			>
				{label}
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Positioner align="start" sideOffset={4}>
					<Menu.Popup className={styles["chooseFrom"]}>
						{items.map(({ id, name }) => (
							<Menu.Item
								key={id}
								onClick={() => {
									onChoose(id);
								}}
							>
								{name}
							</Menu.Item>
						))}
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}
