// The comment an artifact is to open at, for who comes from somewhere else.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { artifactsPlugin } from "../share/plugin.ts";

export const OpenAt = plugin(artifactsPlugin.name).pageSlot<{
	readonly artifact: ThingId;
	readonly comment: string;
} | null>("open-at", { initial: null });
