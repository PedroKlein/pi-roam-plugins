// Every text a person reads.
import { deploysPlugin } from "./plugin.ts";

export const messages = deploysPlugin.messages({
	en: {
		deploys: "Deploys",
		tickRead: "See",
		tickChange: "Deploy",
		approve: "Approve",
		waitsFor: (who: string) => `Waits for ${who}`,
		live: "Live",
		waiting: (app: string, who: string) => `${app} waits for ${who}`,
	},
});
