// Stands in for the Sandboxes plugin where a test has no Docker: a machine of its kind, with the files of this one.
import { obj } from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { sandboxesPlugin } from "./plugin.ts";

export const Sandbox = sandboxesPlugin.thing("sandbox", { implements: Machine, version: 1, input: obj({}), ticks: {} });
