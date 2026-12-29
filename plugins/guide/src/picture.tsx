// A picture of a plugin's readme. Its place is kept while it loads, and goes when there is none.
import { useAction, useHost, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { Shelf } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Pictured } from "./catalog.ts";
import styles from "./guide.module.css";

export function Picture({ of: id }: { readonly of: Pictured }): ReactNode {
	const { t } = useMessages(messages);
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction();
	const [source, setSource] = useState<string | null>();

	useEffect(() => {
		void overlap(async (context) =>
			host.root(async (ctx) => (await ctx.get(Shelf, {})).picture({ id }, ctx), context),
		).then((answer) => {
			setSource(answer.kind === "done" ? answer.value : null);
		});
	}, [host, id, overlap]);

	if (source === null) {
		return null;
	}

	return (
		<div className={styles["picture"]} data-picture={source === undefined ? "loading" : "ready"}>
			{source === undefined ? null : <img alt={t(`${id}Alt`)} src={source} />}
		</div>
	);
}
