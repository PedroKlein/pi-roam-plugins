import { Text } from "@earendil-works/elanor-react";
import { SheetFrame, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";

/** In place of Roam's invite sheet, whose links don't open here. */
export function NoInvites({ onClose }: { readonly onClose: () => void }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<SheetFrame onClose={onClose} title={t("noInvites")}>
			<Text>{t("noInvitesText")}</Text>
		</SheetFrame>
	);
}

/** In place of Roam's link for another device. */
export function NoDeviceLinks(): ReactNode {
	const { t } = useMessages(messages);

	return <Text>{t("noDeviceLinks")}</Text>;
}
