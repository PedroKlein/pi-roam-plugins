// Where the pages of a focus show, and what one page tells the next.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { adhdPlugin } from "../plugin.ts";

const adhdWeb = plugin(adhdPlugin.name);

export const BeginRoute = adhdWeb.modalRoute("focus");
export const RestRoute = adhdWeb.modalRoute("rest");
export const BreakRoute = adhdWeb.modalRoute("break");
export const ParkedRoute = adhdWeb.modalRoute("parked");
export const PickUpRoute = adhdWeb.modalRoute("pick-up");

/** What a focus starts with; the todo being done now and the session on the page without it. */
export interface StartWith {
	readonly session: SessionId;
	readonly goal: string;
}

/** What to pick up: a session first, and the goal that was just reached. */
export interface PickUpWith {
	readonly session?: SessionId;
	readonly reached?: string;
}

let startWith: StartWith | undefined;
let pickUpWith: PickUpWith = {};

export function openBegin(next?: StartWith): void {
	startWith = next;
	openModalRoute(BeginRoute);
}

export function givenStart(): StartWith | undefined {
	return startWith;
}

export function openPickUp(next: PickUpWith = {}): void {
	pickUpWith = next;
	openModalRoute(PickUpRoute);
}

export function givenPickUp(): PickUpWith {
	return pickUpWith;
}
