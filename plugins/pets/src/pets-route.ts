import { plugin } from "@earendil-works/pi-roam/v1/web";
import { petsPlugin } from "../plugin.ts";

/** Where the page of the person's pets shows. */
export const PetsModalRoute = plugin(petsPlugin.name).modalRoute("pets");
