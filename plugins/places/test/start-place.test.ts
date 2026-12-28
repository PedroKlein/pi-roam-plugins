import assert from "node:assert/strict";
import { it } from "node:test";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { startPlace } from "../src/start-place.ts";

const [DEVICE, SANDBOX, SSH] = ["device", "sandbox", "ssh"] as unknown as [MachineId, MachineId, MachineId];
const API = "github.com/acme/api";
const INFRA = "github.com/acme/infra";

const at = (machine: MachineId, folder: string): LocationChoice =>
	({ kind: "folder", location: { machine, folder } }) as LocationChoice;

const asked = {
	text: "",
	repos: [API, INFRA],
	local: [{ identity: API, path: "/code/api" }],
	machines: [{ machine: DEVICE }, { machine: SANDBOX, sandbox: "Sandbox" }],
	usual: null,
	pick: undefined,
	on: undefined,
};

it("leaves a folder on another machine where it is, with nothing to run on", () => {
	const folder = at(SSH, "/srv/app");
	const start = startPlace({ ...asked, pick: { folder }, on: SANDBOX });
	assert.equal(start.location, folder);
	assert.equal(start.runsOn, undefined);
});

it("moves a picked folder to the machine chosen after it", () => {
	const pick = { folder: at(DEVICE, "/notes") };
	assert.deepEqual(startPlace({ ...asked, pick, on: SANDBOX }).location, at(SANDBOX, "/notes"));
	assert.equal(startPlace({ ...asked, pick }).runsOn?.machine, DEVICE);
});

it("starts a named repo on This device when the usual folder is on another machine", () => {
	const start = startPlace({ ...asked, usual: at(SSH, "/srv/app"), text: "Fix api" });
	assert.deepEqual(start.location, at(DEVICE, "/code/api"));
});

it("starts empty in the sandbox chosen, or where there is no other machine", () => {
	const scratch = { kind: "scratch", machine: SANDBOX };
	assert.deepEqual(startPlace({ ...asked, on: SANDBOX }).location, scratch);
	assert.deepEqual(startPlace({ ...asked, machines: asked.machines.slice(1) }).location, scratch);
});

it("doesn't start in a repo that isn't here because the message names it", () => {
	assert.equal(startPlace({ ...asked, text: "Look at infra" }).repo, undefined);
	assert.equal(startPlace({ ...asked, pick: { repo: INFRA } }).repo, INFRA);
});
