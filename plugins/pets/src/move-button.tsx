// The button that puts a pet away, or brings it back.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Owned } from "../contract.ts";
import type { MyPets } from "./around.ts";
import { useKeeping } from "./keeping.ts";
import { useWords } from "./words.ts";

export function MoveButton(props: {
	readonly owned: Owned;
	readonly isHere: boolean;
	readonly send: MyPets["send"];
}): ReactNode {
	const { owned, isHere, send } = props;
	const t = useWords();
	const moving = useAction();
	const keep = useKeeping(send);

	return (
		<>
			<Button
				aria-label={t(isHere ? "putAwayOne" : "bringBackOne", owned.pet.name)}
				density="compact"
				hierarchy="secondary"
				onClick={() => {
					void moving.run(async (ctx) => {
						const id = owned.id === "" ? await keep(owned, ctx) : owned.id;
						await send.putAway({ id, isAway: isHere }, ctx);
					});
				}}
				pending={moving.pending}
			>
				{t(isHere ? "putAway" : "bringBack")}
			</Button>
			<ErrorLine text={moving.error} />
		</>
	);
}
