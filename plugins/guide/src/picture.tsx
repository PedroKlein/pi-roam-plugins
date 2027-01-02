// A picture of a plugin's readme. Its place is kept while it loads, and goes when there is none.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Shelf } from "../contract.ts";
import { messages } from "../messages.ts";
import { useAsked } from "./asked.ts";
import type { Pictured } from "./catalog.ts";
import styles from "./guide.module.css";

export function Picture({ of: id }: { readonly of: Pictured }): ReactNode {
	const { t } = useMessages(messages);
	const source = useAsked(async (ctx) => (await ctx.get(Shelf, {})).picture({ id }, ctx), id);

	if (source === null) {
		return null;
	}

	return (
		<div className={styles["picture"]} data-picture={source === undefined ? "loading" : "ready"}>
			{source === undefined ? null : <img alt={t(`${id}Alt`)} src={source} />}
		</div>
	);
}
