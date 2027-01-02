import { Notice } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import { useWords } from "./words.ts";

/** Says on a question that its answer didn't arrive. */
export function SendFailed(): ReactNode {
	const t = useWords();

	return (
		<Notice.Root live={false} semantic="negative">
			<Notice.Icon />
			<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
		</Notice.Root>
	);
}
