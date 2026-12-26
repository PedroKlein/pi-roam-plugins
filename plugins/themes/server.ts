// The plugin on the server: the active theme of its machine, for the owner alone, and the head script that draws the
// last one before the page connects.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { admitOwner, PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { ActiveTheme } from "./contract.ts";
import { followActiveTheme } from "./src/active-theme.ts";
import { REMEMBERED_SCRIPT } from "./src/remembered.ts";

export default defineFacet((host, facet) => {
	facet.contribute(PageHeadScripts, { source: REMEMBERED_SCRIPT, when: "always" });

	host.serve(
		ActiveTheme,
		(_params, _principal, _admitted, self) => {
			const styles = self.writable<Record<string, string> | null>(null);

			self.onLive(async (ctx) =>
				followActiveTheme((next) => {
					styles.set(next);
				}, ctx),
			);

			return { styles: self.derive([styles], ([now]) => now) };
		},
		{ admit: admitOwner },
	);
});
