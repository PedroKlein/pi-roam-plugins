import { icon } from "../icons.ts";
import { asked, button, pi, said, working } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./terminal.css";

const box = (title: string, lines: string, name = ""): string =>
	`<section class="${name}"><h6>${title}</h6>${lines}</section>`;

const line = (text: string, look = ""): string => `<div class="${look}">${text || "&nbsp;"}</div>`;

const files = line("▼ src", "at") + line("<s>?</s> store.ts") + line("<s>M</s> session.ts");

const diff = [
	line("const sessions = new Map();", "cut"),
	line('import { store } from "./store.ts";', "new"),
	line(""),
	line("export function login(user) {", "cut"),
	line("export async function login(user) {", "new"),
	line("  const id = randomUUID();"),
	line("  sessions.set(id, { user });", "cut"),
	line("  await store.keep({ id, user });", "new"),
	line("  return id;"),
	line("}"),
	line(""),
	line("export function whoIs(id) {", "cut"),
	line("  return sessions.get(id)?.user;", "cut"),
	line("export async function whoIs(id) {", "new"),
	line("  return (await store.find(id))?.user;", "new"),
	line("}"),
].join("");

const lazygit = `<div class="over"><div class="termw in"><div class="top"><span><i class="dot"></i>lazygit</span>${icon("plus")}<a>${icon("side")}Move beside the chat</a>${icon("close")}</div><div class="git"><div>${box("[2]─Files", files, "here")}${box("[3]─Local branches", line("* login-sessions") + line("  main"))}${box("[4]─Commits", line("<em>58eb8891</em> show stock"))}</div>${box("[0]─Unstaged changes", diff)}</div><div class="foot2"><span>storefront, branch login-sessions</span><span>Hide with <kbd>Ctrl+Shift+G</kbd></span></div></div></div>`;

const keys = `<div class="keys"><kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>G</kbd></div>`;

const card = (title: string, about: string, link: string, output: readonly string[], look = ""): string =>
	`<div class="card run ${look}"><div class="rh"><i class="dot"></i><div><b>${title}</b><small>${about}</small></div>${button(link, "text")}</div><pre>${output.join("\n")}</pre></div>`;

const BUILDING = ["building image storefront:9c41e07", "pushing layers 11 of 11"];

export const scene: Scene = {
	start: pi({
		place: "Storefront",
		sessions: [{ title: "Login sessions", isOpen: true }],
		main:
			asked("Move the login sessions out of memory.") +
			said("Sessions now live in Postgres. The tests pass. Look at the changes before I commit."),
	}),
	still: 1,
	beats: [
		{
			say: "The agent is done, and wants you to look at its changes.",
			hold: 600,
			play: async (stage) => {
				await stage.wait(1100);
			},
		},
		{
			say: "One key opens lazygit over the chat, in the folder the agent works in.",
			hold: 2000,
			play: async (stage) => {
				stage.add(".app", keys);
				await stage.wait(450);
				stage.mark(".keys", "down");
				await stage.wait(300);
				stage.add(".app", lazygit);
				stage.remove(".keys");
			},
		},
		{
			say: "The same key hides it. You ask for the deploy, and the agent waits for its end.",
			hold: 1500,
			play: async (stage) => {
				stage.add(".app", keys);
				await stage.wait(300);
				stage.mark(".keys", "down");
				await stage.wait(300);
				stage.remove(".over");
				stage.remove(".keys");
				await stage.type(".composer span", "Commit it and deploy to staging.");
				await stage.wait(200);
				stage.fill(".composer span", "Message Pi…");
				stage.add(".log", asked("Commit it and deploy to staging."));
				await stage.wait(400);
				stage.add(
					".log",
					card("Deploy to staging is running", "Started 0 s ago. Pi hears when it ends", "Watch", BUILDING),
				);
				stage.add(
					".chat",
					`<div class="waits">${icon("bell")}<span>Pi goes on when <b>Deploy to staging</b> ends</span>${button("Stop waiting", "text")}</div>`,
				);
			},
		},
		{
			say: "The deploy fails, and the agent goes on by itself. You didn't have to watch it.",
			hold: 2400,
			play: async (stage) => {
				stage.swap(
					".run",
					card(
						"Deploy to staging ended with an error",
						"After 2 min, exit code 1",
						"Open",
						[...BUILDING.slice(1), '<s>error: "expires_at" cannot be cast</s>'],
						"failed",
					),
				);
				stage.remove(".waits");
				stage.add(".log", working);
				await stage.wait(1100);
				stage.remove(".w");
				stage.add(
					".log",
					said(
						"The migration can't turn the old text column into a date by itself. Staging still runs the old version.",
					),
				);
			},
		},
	],
};
