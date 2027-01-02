import "./places.css";
import { icon } from "../icons.ts";
import { asked, pi, type Session, said, tab, working } from "../parts.ts";
import type { Scene } from "../player.ts";

const MESSAGE = "Refunds fail when orders-api retries";

const sub = (name: string, isOn = false): string =>
	`<div class="n sub${isOn ? " on" : ""}" data-id="${name}">${icon("folder")}${name}</div>`;

const work = (main: string, isPage: boolean, sessions: readonly Session[]): string => {
	const html = pi({
		place: "Work",
		sessions,
		tabs: `<span class="crumb">${icon("list")}${isPage ? "Work" : "New checkout"} / <b>${isPage ? "New checkout" : "Refunds fail when…"}</b></span>${isPage ? "" : tab("Chat", { isOpen: true })}`,
		main,
		hasComposer: !isPage,
	})
		.replace(`<div class="n f">${icon("folder")}Work</div>`, `<div class="n f">${icon("layers")}Work</div>`)
		.replace(
			'<div class="s',
			`${sub("Docs for partners")}${sub("Faster search")}${sub("New checkout", isPage)}<div class="s`,
		);

	return `<div class="view${isPage ? " page" : ""}">${html}</div>`;
};

const repo = (name: string): string => `<div class="repo"><b>${name}</b>northwind${icon("right")}</div>`;

const startsIn = (name: string): string => `Starts in <b>${name}</b>${icon("down")}`;

const page = `<h3>New checkout</h3><p>Workstream in Work</p>
<div class="box"><div><span class="typed"><span class="ph">Message Pi…</span></span></div><div>${icon("plus")}<span class="up">${icon("up")}</span></div></div>
<div class="from"><span class="in-repo">${startsIn("storefront")}</span><span class="why"></span></div>
<div class="two"><div class="mem"><div class="hd"><b>Memory</b><a>${icon("pencil")}Edit</a></div>
<h5>Decided</h5><ul><li>Login sessions live in Postgres, not Redis.</li><li>Prices are in cents everywhere.</li></ul>
<small>Agents here read this at the start and keep it up to date.</small></div>
<div class="repos"><div class="hd"><b>Repos</b><a>${icon("plus")}Add</a></div>${["storefront", "orders-api", "mailer", "infra"].map(repo).join("")}</div></div>`;

const older: readonly Session[] = [{ title: "Refund mails", at: "1d" }];

export const scene: Scene = {
	start: work(page, true, older),
	still: 1,
	beats: [
		{
			say: "One piece of work, four repos. Its page keeps them, and what you decided.",
			hold: 1300,
			play: async (stage) => {
				await stage.wait(700);
			},
		},
		{
			say: "Name a repo in your message, and the session starts in that one.",
			hold: 1000,
			play: async (stage) => {
				await stage.point(".typed");
				stage.fill(".typed", '<span class="t1"></span><span class="t2"></span>');
				stage.mark(".up", "ready");
				await stage.type(".t1", "Refunds fail when orders-api");
				stage.fill(".in-repo", startsIn("orders-api"));
				stage.mark(".in-repo", "tint");
				stage.fill(".why", "Named in your message");
				await stage.type(".t2", " retries");
			},
		},
		{
			say: "The agent knows what was decided before. You don't explain it again.",
			hold: 1700,
			play: async (stage) => {
				await stage.click(".up");
				stage.swap(".view", work(asked(MESSAGE) + working, false, [{ title: MESSAGE, isOpen: true }, ...older]));
				await stage.wait(900);
				stage.swap(
					".w",
					said(
						"The retry sends the refund twice. I fixed it in <code>orders-api</code>, in cents, as you decided.",
					),
				);
			},
		},
		{
			say: "New decisions go into the memory, for whoever works on this next.",
			hold: 2400,
			play: async (stage) => {
				await stage.click("[data-id='New checkout']");
				stage.swap(".view", work(page, true, [{ title: MESSAGE }, ...older]));
				await stage.wait(500);
				stage.add(".mem ul", '<li class="fresh">A refund has one key, also when it is retried.</li>');
				const log = stage.find(".log");
				log.scrollTop = log.scrollHeight;
			},
		},
	],
};
