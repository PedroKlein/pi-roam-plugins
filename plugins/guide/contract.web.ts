// What the page's parts share: the pane beside a session of Guide's.
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { guidePlugin } from "./plugin.ts";

export const GuidePane = plugin(guidePlugin.name).sidePart<undefined>("pane");
