// The plugin on the server, on the Mac it alerts on and keeps awake: one watcher for the owner, whatever pages are open.
import { execFile } from "node:child_process";
import {
	contribute,
	defineFacet,
	nul,
	reportError,
	reportWarning,
	union,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime, serveMarks, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { AlertsState, Awake, Away, Looking, Muted, Opened, PREFERENCES, Sessions } from "./contract.ts";
import { awayPlugin } from "./plugin.ts";
import { startHelper } from "./src/helper.ts";
import { watchAsOwner } from "./src/watcher.ts";

const PI_APP = "com.earendil.pi-roam";

/** The one watcher and what it says, held by the plugin itself for as long as it is installed. */
const Watch = awayPlugin.local("watch", {
	version: 1,
	params: {},
	members: { awake: Awake, alerts: AlertsState, opened: union([Opened, nul()]) },
});

export default defineFacet((host, facet) => {
	facet.contribute(Preferences, [...PREFERENCES]);
	serveMarks(host, [Muted]);
	serveSelections(host, [Sessions]);

	host.serve(Watch, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const awake = self.writable<Awake>({ state: "may-sleep", working: 0 });
		const alerts = self.writable<AlertsState>("starting");
		const opened = self.writable<Opened | null>(null);
		const looking = self.derive([host.references(Looking)], ([pages]) => pages.map(({ params }) => params.at));

		self.onLive(async (ctx) => {
			const helper = startHelper(
				runtime.value.cacheDir,
				(next) => {
					alerts.set(next);
				},
				ctx,
			);

			try {
				await watchAsOwner(
					{
						runtime: runtime.value,
						helper,
						looking,
						awake: (next) => {
							awake.set(next);
						},
						opened: (next) => {
							opened.set(next);

							execFile("open", ["-b", PI_APP], (error) => {
								if (error !== null) {
									reportWarning(`away: the Pi app didn't open: ${error.message}`, ctx);
								}
							});
						},
					},
					ctx,
				);
			} catch (error) {
				if (ctx.abortSignal?.aborted !== true) {
					reportError("away: watching sessions and requests", error, ctx);
				}
			}
		});

		return {
			awake: self.derive([awake], ([now]) => now),
			alerts: self.derive([alerts], ([now]) => now),
			opened: self.derive([opened], ([now]) => now),
		};
	});

	contribute(host, awayPlugin.id("keep-watching"), (self) => {
		const { awake } = self.get(Watch, {});

		self.onLive(async (ctx) => {
			await awake.watch(ctx);
			await untilAborted(ctx);
		});
	});

	host.serve(
		Away,
		(_params, _principal, _admitted, self) => {
			const { awake, alerts, opened } = self.get(Watch, {});

			return { awake, alerts, opened };
		},
		{ admit: admitOwner },
	);

	host.serve(Looking, () => ({}), { admit: admitOwner });
});
