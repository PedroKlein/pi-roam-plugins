// The browser app the agents' browsers run, chosen by an owner among those installed on This device: one with the
// device's own policies (a client certificate picked by itself, say) gets through sites agent-browser's Chrome for
// Testing hangs on.
import { existsSync } from "node:fs";
import {
	type FacetHost,
	invalid,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { BrowserApp } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";

/** Chromium browsers agent-browser can start, where each installs on macOS and Linux. */
const KNOWN_APPS = [
	{
		name: "Microsoft Edge",
		paths: ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/microsoft-edge"],
	},
	{
		name: "Google Chrome",
		paths: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"],
	},
	{ name: "Brave", paths: ["/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", "/usr/bin/brave-browser"] },
	{ name: "Chromium", paths: ["/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/chromium"] },
	{ name: "Vivaldi", paths: ["/Applications/Vivaldi.app/Contents/MacOS/Vivaldi", "/usr/bin/vivaldi"] },
] as const;

const Chosen = browserPlugin.document("app", {
	schema: obj({ path: union([str(), nul()]) }),
	version: 1,
	persist: true,
	checkpointWhen: () => true,
	initial: () => ({ path: null }),
});

/** The app chosen, for the server's own code: `BrowserApp` admits only owners. */
export const ChosenApp = browserPlugin.local("chosen-app", {
	version: 1,
	params: {},
	members: { path: union([str(), nul()]), choose: method(obj({ path: union([str(), nul()]) })) },
});

/** Serves `ChosenApp`, and `BrowserApp` to the owners. */
export function serveBrowserApp(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ChosenApp, (_params, self) => {
		const chosen = self.document(Chosen);

		return {
			path: self.derive([chosen], ([{ path }]) => path),
			choose: async ({ path }, ctx) => {
				await chosen.change((draft) => {
					draft.path = path;
				}, ctx);

				return null;
			},
		};
	});

	host.serve(
		BrowserApp,
		(_params, _principal, _admitted, self) => {
			const chosen = self.get(ChosenApp, {});

			return {
				chosen: chosen.path,
				installed: self.derive([chosen.path], () => installedApps()),
				choose: async ({ path }, ctx) => {
					// Only an app found here: agent-browser runs the path as a program.
					if (path !== null && !installedApps().some((app) => app.path === path)) {
						throw invalid("args", `browser: ${path} is not a browser app installed on This device`);
					}

					await chosen.choose({ path }, ctx);

					return null;
				},
			};
		},
		{ admit: admitOwner },
	);
}

function installedApps(): { name: string; path: string }[] {
	return KNOWN_APPS.flatMap(({ name, paths }) => {
		const path = paths.find((candidate) => existsSync(candidate));

		return path === undefined ? [] : [{ name, path }];
	});
}
