import type { PersonId } from "@earendil-works/pi-roam/v1";
import { useMe } from "@earendil-works/pi-roam/v1/web";

export function useMyId(): PersonId | undefined {
	const me = useMe();

	return me?.kind === "person" ? me.person : undefined;
}
