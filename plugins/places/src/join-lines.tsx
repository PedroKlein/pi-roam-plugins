import { IconButton } from "@earendil-works/elanor-react";
import { CloseIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { JSX } from "react";
import { messages } from "../messages.ts";
import type { Connection } from "./connections.ts";
import type { Join } from "./joins.ts";
import styles from "./places.module.css";
import { useConnectionWords } from "./words.ts";

/** What joins two workstreams, a line each: a connection of their repos, or the reason one references the other. */
export function JoinLines({
	joins,
	onRemove,
}: {
	readonly joins: readonly Join[];
	/** Removes the reference of a join, for those that can be removed here. */
	readonly onRemove?: (join: Join) => { readonly label: string; readonly run: () => void } | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<>
			{joins.flatMap((join) => {
				const remove = join.reason === undefined ? undefined : onRemove?.(join);

				return [
					...join.connections.map((connection) => (
						<div key={`${connection.from} ${connection.kind} ${connection.to}`} className={styles["link"]}>
							<div className={styles["grow"]}>
								<ConnectionSentence connection={connection} />
								{connection.note !== "" && <p className={styles["quiet"]}>{connection.note}</p>}
							</div>
						</div>
					)),
					...(join.reason === undefined
						? []
						: [
								<div key={`${join.from} ${join.to}`} className={styles["link"]}>
									<div className={styles["grow"]}>
										<strong>{t("byHand")}</strong>
										{join.reason !== "" && <p className={styles["quiet"]}>{join.reason}</p>}
									</div>
									{remove !== undefined && (
										<IconButton
											aria-label={remove.label}
											className={styles["removeLink"]}
											hierarchy="tertiary"
											onClick={remove.run}
										>
											<CloseIcon />
										</IconButton>
									)}
								</div>,
							]),
				];
			})}
		</>
	);
}

function ConnectionSentence({ connection }: { readonly connection: Connection }): JSX.Element {
	const [from, verb, to] = useConnectionWords()(connection);

	return (
		<>
			<strong>{from}</strong> <span className={styles["quiet"]}>{verb}</span> <strong>{to}</strong>
		</>
	);
}
