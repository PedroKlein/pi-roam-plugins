// What a plugin can't do without, looked up on Pi's machine.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { BASES, NEEDS, type PluginId } from "./catalog.ts";
import { useChecks } from "./checks.ts";
import styles from "./guide.module.css";

export function Needs({ id }: { readonly id: PluginId }): ReactNode {
	const { t } = useMessages(messages);
	const needs = NEEDS[id] ?? [];
	const { isHere, again, pending, error } = useChecks(needs);

	return (
		<section className={styles["needs"]}>
			<h2>{t("whatItNeeds")}</h2>
			<ul className={styles["box"]}>
				{needs.map((need) => {
					const here = isHere(need);
					const missing = here === undefined ? t("checking") : t(`${need}Missing`);

					return (
						<li key={need}>
							<div>
								<strong>{t(`${need}Need`)}</strong>
								<p>{here === true ? t("youHaveIt") : missing}</p>
							</div>
							{here === false ? (
								<Button
									hierarchy="tertiary"
									onClick={() => {
										again(need);
									}}
									pending={pending}
								>
									{t("checkAgain")}
								</Button>
							) : null}
						</li>
					);
				})}
				{BASES[id]?.map((base) => (
					<li key={base}>
						<div>
							<strong>{t(`${base}Name`)}</strong>
							<p>{t("addedWithIt")}</p>
						</div>
					</li>
				))}
			</ul>
			<ErrorLine text={error} />
		</section>
	);
}
