// The sessions a focus leaves alone, why, and a way to park them too.
import { Button } from "@earendil-works/elanor-react";
import type { SelectionRow, SessionId } from "@earendil-works/pi-roam/v1";
import { ReadAt } from "@earendil-works/pi-roam/v1/sessions";
import { SheetFrame, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./focus.module.css";
import { idOfRow } from "./focus-here.ts";

interface MoreProps {
	readonly rows: readonly SelectionRow[];
	/** Those the person took out themselves. */
	readonly left: readonly SessionId[];
	/** How many more can be parked. */
	readonly max: number;
	readonly onPark: (sessions: readonly SessionId[]) => void;
}

export function ParkMore(props: MoreProps): ReactNode {
	const { t } = useMessages(messages);
	const [isOpen, setOpen] = useState(false);

	const close = () => {
		setOpen(false);
	};

	return (
		<div className={styles["others"]}>
			<span>{t("othersStayOut", props.rows.length)}</span>
			<Button
				data-park-more=""
				hierarchy="tertiary"
				onClick={() => {
					setOpen(true);
				}}
			>
				{t("parkMore")}
			</Button>
			{isOpen ? <Others {...props} close={close} /> : null}
		</div>
	);
}

function Others({ rows, left, max, onPark, close }: MoreProps & { readonly close: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const [picked, setPicked] = useState<readonly SessionId[]>([]);

	const whyNot = (row: SelectionRow) => {
		if (left.includes(idOfRow(row))) {
			return t("youLeftItOut");
		}

		return t(row.marks[ReadAt.name] === undefined ? "neverOpened" : "wasRead");
	};

	return (
		<SheetFrame onClose={close} title={t("parkMoreSessions")}>
			<div className={styles["others"]} data-others="">
				<p>{t("whatIsParked")}</p>
				<ul>
					{rows.map((row) => {
						const session = idOfRow(row);
						const isPicked = picked.includes(session);

						return (
							<li key={session}>
								<label>
									<input
										checked={isPicked}
										disabled={!isPicked && picked.length >= max}
										onChange={() => {
											setPicked(isPicked ? picked.filter((each) => each !== session) : [...picked, session]);
										}}
										type="checkbox"
									/>
									<span>
										{row.name}
										<small>
											{whyNot(row)} · <TimeAgo at={row.touchedAt} />
										</small>
									</span>
								</label>
							</li>
						);
					})}
				</ul>
				<div className={styles["beginActs"]}>
					<Button
						disabled={picked.length === 0}
						hierarchy="primary"
						onClick={() => {
							onPark(picked);
							close();
						}}
					>
						{t("parkThese", picked.length)}
					</Button>
					<Button hierarchy="tertiary" onClick={close}>
						{t("cancel")}
					</Button>
				</div>
			</div>
		</SheetFrame>
	);
}
