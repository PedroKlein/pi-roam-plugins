// A machine of a kind of its own. Its files are the ones here, but only the session's worker gets at them.
import { obj } from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { boxPlugin } from "./plugin.ts";

export const Box = boxPlugin.thing("box", { implements: Machine, version: 1, input: obj({}), ticks: {} });
