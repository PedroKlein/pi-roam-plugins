// The way to the list: a row in the coding app's sidebar, with how many need the person.
import { ButtonLink } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { PullIcon } from "./icons.tsx";
import styles from "./pulls.module.css";
import { useLooking, usePulls } from "./pulls-here.ts";
import { PullsRoute } from "./pulls-page.tsx";
import { needsYou } from "./standing.ts";

export function RailRow(): ReactNode {
	const { t } = useMessages(messages);
	const href = useModalRouteHref();
	const here = usePulls();
	useLooking(here?.act, false);

	if (here === undefined) {
		return null;
	}

	const count = here.pulls.filter(needsYou).length;

	return (
		<ButtonLink
			className={styles["rail"]}
			data-pulls-row=""
			hierarchy="tertiary"
			href={href(PullsRoute)}
			iconStart={<PullIcon />}
		>
			<span>{t("pullRequests")}</span>
			{count === 0 ? null : <span className={styles["railCount"]}>{count}</span>}
		</ButtonLink>
	);
}
