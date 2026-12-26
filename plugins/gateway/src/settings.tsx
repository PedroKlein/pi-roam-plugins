// A gateway's Settings part: the way to its page, then what any model provider shows.
import {
	ActionRow,
	ErrorLine,
	LanIcon,
	RowList,
	type ThingSettingsProps,
	useAction,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { ModelsRefreshedRow, PromptCacheSettings } from "@earendil-works/pi-roam/v1/web/providers";
import type { ReactNode } from "react";
import { type GatewayKind, GatewayView } from "../contract.ts";
import { messages } from "../messages.ts";

export const SETTINGS_READ = ["modelsRefreshedAt", "promptCache"] as const;

type Props = ThingSettingsProps<typeof GatewayKind, typeof SETTINGS_READ>;

export function GatewaySettings({ workspace, thing, held, readOnly }: Props): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { modelsRefreshedAt, promptCache } = held.data;
	const manage = readOnly ? undefined : held.can.manage;
	const refreshing = useAction(manage);
	const refresh = manage?.refreshModels;

	return (
		<div data-gateway-settings="">
			<RowList>
				<ActionRow
					href={links.href({ kind: "thing", workspace, thing }, { kind: "view", view: GatewayView })}
					Icon={LanIcon}
					label={t("openGateway")}
				/>
				<ModelsRefreshedRow
					refreshedAt={modelsRefreshedAt}
					{...(refresh === undefined
						? {}
						: {
								refresh: {
									run: () => void refreshing.run(async (ctx) => refresh({}, ctx)),
									pending: refreshing.pending,
								},
							})}
				/>
			</RowList>
			<ErrorLine text={refreshing.error} />
			<PromptCacheSettings promptCache={promptCache} provider={thing} set={manage?.setPromptCache} />
		</div>
	);
}
