import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { RowList } from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import type { ReactNode } from "react";

/** Which model an agent of `place` works with; none is what new sessions there start with. */
export function ModelField({
	place,
	model,
	onChange,
}: {
	readonly place: WorkspaceId;
	readonly model: ModelChoice | undefined;
	readonly onChange: (model: ModelChoice | undefined) => void;
}): ReactNode {
	const offered = useSessionModels(place, "new");

	return (
		<RowList>
			<ModelPicker
				models={offered.kind === "ready" ? offered.rows : undefined}
				onChange={onChange}
				onNone={() => {
					onChange(undefined);
				}}
				value={model ?? null}
				variant="rows"
			/>
		</RowList>
	);
}
