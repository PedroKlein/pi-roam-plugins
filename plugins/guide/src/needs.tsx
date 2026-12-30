// What a plugin can't do without, looked up on Pi's machine.
import { Button } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHost, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Bench, type Checked } from "../contract.ts";
import { messages } from "../messages.ts";
import { BASES, type PluginId } from "./catalog.ts";
import styles from "./guide.module.css";

export function Needs({ id }: { readonly id: PluginId }): ReactNode {
	const { t } = useMessages(messages);
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap, pending, error } = useAction();
	const [checked, setChecked] = useState<readonly Static<typeof Checked>[]>([]);

	const check = useCallback(() => {
		void overlap(async (context) =>
			host.root(async (ctx) => (await ctx.get(Bench, {})).check({ id }, ctx), context),
		).then((answer) => {
			if (answer.kind === "done") {
				setChecked(answer.value);
			}
		});
	}, [host, id, overlap]);

	useEffect(() => {
		check();
	}, [check]);

	return (
		<section className={styles["needs"]}>
			<h2>{t("whatItNeeds")}</h2>
			<ul className={styles["box"]}>
				{checked.length === 0 && pending ? <li>{t("checking")}</li> : null}
				{checked.map(({ need, here }) => (
					<li data-need={need} data-here={here} key={need}>
						<div>
							<strong>{t(`${need}Need`)}</strong>
							<p>{here ? t("youHaveIt") : t(`${need}Missing`)}</p>
						</div>
						{here ? null : (
							<Button hierarchy="tertiary" onClick={check} pending={pending}>
								{t("checkAgain")}
							</Button>
						)}
					</li>
				))}
				{BASES[id]?.map((base) => (
					<li key={base}>
						<div>
							<strong>{t(`${base}Name`)}</strong>
							<p>{t("addedWithIt")}</p>
						</div>
					</li>
				))}
				<li>
					<div>
						<strong>{t("roamNeed")}</strong>
						<p>{t("youHaveIt")}</p>
					</div>
				</li>
			</ul>
			<ErrorLine text={error} />
		</section>
	);
}
