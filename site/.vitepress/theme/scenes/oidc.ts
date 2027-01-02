import { icon } from "../icons.ts";
import { asked, pi, said } from "../parts.ts";
import type { Scene } from "../player.ts";
import "./oidc.css";

const browser = (who: string, url: string, page: string): string =>
	`<div class="browser"><div class="addr"><div class="dotsb"><i></i><i></i><i></i></div><span>${icon("lock")}${url}</span><em>${who}</em></div><div class="page">${page}</div></div>`;

const provider = (name: string, host: string, id: string): string =>
	`<div class="prov" data-id="${id}"><b>${name}</b><span>${host}</span></div>`;

const signIn = `<div class="col"><h4>Sign in to pi.example.com</h4><p>Choose where your account is. You come back to the page you opened.</p>${provider("Example staff", "login.example.com", "staff")}${provider("Partners", "id.partner.example", "partners")}${provider("Contractors", "sso.contractors.example", "contractors")}</div>`;

const refused = `<div class="col in"><h4>You can't use this server yet</h4><p>You signed in with Example staff as Eve Martin, who isn't in a group that may use pi.example.com. Ask for one of these:</p><ul><li>Platform</li><li>Payments</li><li>Support</li></ul><div class="prov mid"><span>Use another account</span></div><a>Use another provider</a></div>`;

const group = (name: string, about: string, role: string): string =>
	`<div class="group"><div><b>${name}</b><small>${about}</small></div><span>${role}</span></div>`;

const settings = `<div class="dim"></div><div class="sheet in"><h4>Example staff${icon("close")}</h4><h6>Provider</h6>${group("login.example.com", "Checked at 12:00 PM", "Answering")}<h6>Groups that may sign in</h6><div class="groups"></div></div>`;

const GROUPS = [
	["Platform", "platform-team, 4 people", "Admin at Global"],
	["Payments", "payments-team, 9 people", "Editor at Global"],
	["Support", "support-l2, 10 people", "Set in Share"],
] as const;

const pricing = pi({
	place: "Storefront",
	sessions: [{ title: "Pricing page", isOpen: true }],
	main:
		asked("Show the yearly price next to the monthly one.") +
		said("Both prices are on the page now, and the yearly one says how much it saves."),
});

export const scene: Scene = {
	start: browser("Ana", "pi.example.com", signIn),
	still: 3,
	beats: [
		{
			say: "Ana opens a link to your team's Pi, and signs in with the account she has.",
			hold: 700,
			play: async (stage) => {
				await stage.wait(1000);
				await stage.click("[data-id=staff]");
				stage.fill(".page", '<p class="alone">Signing in…</p>');
			},
		},
		{
			say: "She is in, on the session she opened. Nobody had to send her an invite.",
			hold: 1900,
			play: async (stage) => {
				stage.fill(".page", pricing);
				await stage.wait(400);
			},
		},
		{
			say: "Eve isn't in a group that may use it, and reads which ones to ask for.",
			hold: 2300,
			play: async (stage) => {
				stage.fill(".addr em", "Eve");
				stage.fill(".page", refused);
				await stage.wait(400);
			},
		},
		{
			say: "Groups decide who gets in and with which role, so you keep no list by hand.",
			hold: 2400,
			play: async (stage) => {
				stage.fill(".addr em", "Admin");
				stage.fill(".page", settings);
				await stage.wait(500);
				for (const [name, about, role] of GROUPS) {
					stage.add(".groups", group(name, about, role));
					await stage.wait(350);
				}
			},
		},
	],
};
