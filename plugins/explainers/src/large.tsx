// The large view and the tab: the same parts, with the list beside them where there is room.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	plugin,
	type RouteShape,
	type ThingViewProps,
	useMessages,
	useNarrowViewport,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import { OtherScheme, useLook } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { ArtifactRoom, Large, type RoomProps, Small, Window } from "../artifacts/web.tsx";
import { type ExplainerId, ExplainerKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { explainersPlugin } from "../plugin.ts";
import { Column, type ColumnProps } from "./column.tsx";
import { EXPLAINER_READ, type HeldExplainer } from "./piece-frame.tsx";

export const LargeView = plugin(explainersPlugin.name).modalRoute("large");

interface Shown {
	readonly workspace: WorkspaceId;
	readonly explainer: ExplainerId;
}

export const largeRoute: RouteShape<Shown> = {
	parse: ([workspace, explainer, ...inner]) =>
		workspace === undefined || explainer === undefined
			? undefined
			: { value: { workspace: workspace as WorkspaceId, explainer: explainer as ExplainerId }, inner },
	format: ({ workspace, explainer }) => [workspace, explainer],
};

export function openLarge(workspace: WorkspaceId, explainer: ExplainerId): void {
	openModalRoute(LargeView, largeRoute.format({ workspace, explainer }));
}

export function LargePage({ route, close }: ModalRouteProps<Shown>): ReactNode {
	const { workspace, explainer } = route.value;
	const hold = useThing(ExplainerKind, workspace, explainer, EXPLAINER_READ);
	const look = useLook(workspace, explainer);

	return (
		<Window close={close}>
			{hold.kind === "ready" && look !== undefined ? (
				<Whole {...route.value} close={close} held={hold.held} style={look.data.style} />
			) : null}
		</Window>
	);
}

type Target = ColumnProps["target"];

function Whole({
	held,
	style,
	workspace,
	explainer,
	close,
}: Shown & { readonly held: HeldExplainer; readonly style: Style; readonly close: () => void }): ReactNode {
	const isNarrow = useNarrowViewport();
	const [target, setTarget] = useState<Target>();
	const [isOther, setOther] = useState(false);
	const [following, setFollowing] = useState<string>();

	return (
		<ExplainerRoom explainer={explainer} held={held} onTarget={setTarget} workspace={workspace}>
			{(room): ReactNode => (
				<Large
					actions={isNarrow ? null : <OtherScheme isOther={isOther} onChange={setOther} style={style} />}
					close={close}
					name={held.data.name}
					onFollow={setFollowing}
				>
					<Column
						following={following}
						hasList={!isNarrow}
						held={held}
						isOther={isOther}
						onStopFollowing={() => {
							setFollowing(undefined);
						}}
						room={room}
						style={style}
						target={target}
					/>
				</Large>
			)}
		</ExplainerRoom>
	);
}

type SmallProps = ThingViewProps<typeof ExplainerKind, typeof EXPLAINER_READ>;

export function SmallView({ held, workspace, thing }: SmallProps): ReactNode {
	const look = useLook(workspace, thing);
	const [target, setTarget] = useState<Target>();

	return look === undefined ? null : (
		<ExplainerRoom explainer={thing} held={held} onTarget={setTarget} workspace={workspace}>
			{(room): ReactNode => (
				<Small
					name={held.data.name}
					onLarge={() => {
						openLarge(workspace, thing);
					}}
				>
					<Column held={held} room={room} style={look.data.style} target={target} />
				</Small>
			)}
		</ExplainerRoom>
	);
}

/** An explainer's room, in its own words. */
function ExplainerRoom({
	held,
	explainer,
	onTarget,
	...room
}: Pick<RoomProps, "workspace" | "children"> & {
	readonly held: HeldExplainer;
	readonly explainer: ExplainerId;
	readonly onTarget: (target: Target) => void;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<ArtifactRoom
			{...room}
			artifact={explainer}
			kind={ExplainerKind.name}
			onShow={(piece) => {
				onTarget({ piece });
			}}
			words={{
				piece: (id) => t("onPart", held.data.pieces.find((each) => each.id === id)?.title ?? id),
				whole: t("wholePart"),
				noComments: t("noComments"),
				nothingOpen: t("nothingOpen"),
				partGone: t("partGone"),
				back: t("back"),
			}}
		/>
	);
}
