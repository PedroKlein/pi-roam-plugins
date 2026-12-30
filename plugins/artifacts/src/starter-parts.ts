// The parts of the starters as a mockup's design system shows them, each with its states.
import type { System } from "../share/looks.ts";

type Parts = System["parts"];

const icon = (name: string): string => `<i data-icon="${name}"></i>`;

const BUTTON: Parts[number] = {
	name: "Button",
	about: "One main button in a view. `.btn`, with `.main`, `.quiet`, `.bad`, `.small`, `.icon` or `.wide`.",
	states: [
		{ label: "Main", html: `<button class="btn main">Send invoice</button>` },
		{ label: "Plain", html: `<button class="btn">${icon("download")}Export</button>` },
		{ label: "Quiet", html: `<button class="btn quiet">Cancel</button>` },
		{ label: "Off", html: `<button class="btn main" disabled>Send invoice</button>` },
	],
};

const FIELD: Parts[number] = {
	name: "Field",
	about: "A label above, help or what is wrong below. `.field` with an `input`, `select` or `.input` with an icon.",
	states: [
		{ label: "Ready", html: `<label class="field"><span>Email</span><input value="ines@example.com"></label>` },
		{
			label: "Wrong",
			html: `<label class="field"><span>Email</span><input value="ines@" aria-invalid="true"><span class="error">${icon("circle-alert")}Add what comes after the @.</span></label>`,
		},
		{ label: "Search", html: `<div class="input">${icon("search")}<input placeholder="Name or number"></div>` },
		{
			label: "Choice",
			html: `<label class="field"><span>Pay within</span><select><option>14 days</option></select></label>`,
		},
	],
};

const SWITCHES: Parts[number] = {
	name: "Choices",
	about: "A checkbox to pick several, a radio for one of a few, `.switch` for what works at once, `.segment` for views.",
	states: [
		{
			label: "Checkbox",
			html: `<label class="check"><input type="checkbox" checked>Send me a copy</label>`,
		},
		{ label: "Switch", html: `<label class="row"><input type="checkbox" class="switch" checked>Reminders</label>` },
		{
			label: "Views",
			html: `<div class="segment"><button aria-pressed="true">Week</button><button>Month</button></div>`,
		},
	],
};

const STATUS: Parts[number] = {
	name: "Status",
	about: "A word with a dot: `.status` with `.good`, `.warn`, `.bad` or `.main`. `.tag` for counts and kinds.",
	states: [
		{ label: "Good", html: `<span class="status good">Paid</span>` },
		{ label: "Careful", html: `<span class="status warn">Due today</span>` },
		{ label: "Bad", html: `<span class="status bad">12 days late</span>` },
		{ label: "Quiet", html: `<span class="status">Draft</span>` },
	],
};

const TABLE: Parts[number] = {
	name: "Table",
	about: "For more than five things of one kind. `.table` in a `.panel`; numbers with `.right`.",
	states: [
		{
			label: "Rows",
			html: `<section class="panel"><table class="table"><thead><tr><th>Customer</th><th>Status</th><th class="right">Amount</th></tr></thead><tbody><tr><td class="strong">Henrik Vaal</td><td><span class="status good">Paid</span></td><td class="right">€5,980.00</td></tr><tr><td class="strong">Bakery Sol</td><td><span class="status bad">Late</span></td><td class="right">€2,675.50</td></tr></tbody></table></section>`,
		},
	],
};

const WRONG: Parts[number] = {
	name: "When things go wrong",
	about: "Say what happened and what to do. `.empty`, `.notice` and `.skeleton`.",
	states: [
		{
			label: "Nothing to show",
			html: `<section class="panel empty" style="padding:24px"><span class="tile">${icon("file-text")}</span><h3>No invoices yet</h3><p>Send your first one and it shows here.</p></section>`,
		},
		{
			label: "It failed",
			html: `<div class="notice bad">${icon("circle-alert")}<div class="grow"><div class="strong">Your card was refused</div>Nothing was paid. Try another card.</div></div>`,
		},
		{
			label: "Loading",
			html: `<div class="stack gap-3"><div class="skeleton" style="width:60%"></div><div class="skeleton"></div><div class="skeleton" style="width:80%"></div></div>`,
		},
	],
};

const CHART: Parts[number] = {
	name: "Chart",
	about:
		'Drawn from its numbers: `<div class="chart" data-chart="line" data-series="4,8,6;3,5,4" data-labels="Mon,Tue,Wed">`. ' +
		"Also `area`, `bar`, `donut` and `spark`, with `data-unit`.",
	states: [
		{
			label: "Bars",
			html: `<div class="chart" style="height:150px" data-chart="bar" data-series="18,21,17,25;12,14,15,14" data-labels="Mar,Apr,May,Jun"></div>`,
		},
		{
			label: "Line",
			html: `<div class="chart" style="height:150px" data-chart="area" data-series="18,22,20,27,25,32" data-labels="Jan,Feb,Mar,Apr,May,Jun"></div>`,
		},
	],
};

const SHELL: Parts[number] = {
	name: "Page",
	about:
		"`.app` holds `.side` (with `.brand` and `.nav`) and `.main-col` (with `.top` and `.body`). In the body a " +
		"`.page-head`, `.panel`s, `.stats`, a `.split`. `.app.with-details` adds a `.details` pane on the right for what is " +
		"chosen; `.app.no-side` has that pane and no sidebar. The good screens show it whole.",
	states: [],
};

const PHONE_SHELL: Parts[number] = {
	name: "Page",
	about:
		"`.phone` holds `.phone-status`, `.phone-bar` (or a title in the body), `.phone-body`, then `.phone-foot` with the " +
		"main button, or `.tabbar`. A `.sheet` comes up over it. The good screens show it whole.",
	states: [],
};

const GROUP: Parts[number] = {
	name: "Group",
	about: "Rows that belong together. `.group`, with a `.group-title` above.",
	states: [
		{
			label: "Rows",
			html: `<section class="group"><a href="#"><span class="tile main">${icon("bed-double")}</span><div class="grow"><div class="strong">Ridge House</div><small class="muted">2 beds, dinner at 18:30</small></div>${icon("chevron-right")}</a><a href="#"><span class="tile">${icon("cloud-rain")}</span><div class="grow"><div class="strong">Rain from 14:00</div><small class="muted">12° at the pass</small></div>${icon("chevron-right")}</a></section>`,
		},
	],
};

const PHOTO: Parts[number] = {
	name: "Photo",
	about:
		"Stands where a photo will be. `.photo` with the `data-tone` nearest to its subject: 1 sand and sky, 2 clay, 3 leaves, " +
		"4 coffee and wood, 5 dusk, 6 water. For a product, draw its simple shape on it as SVG and say what it shows in `aria-label`.",
	states: [
		{
			label: "A place",
			html: `<div class="photo" data-tone="3" style="height:150px" role="img" aria-label="The valley from the hut"></div>`,
		},
		{
			label: "A product",
			html: `<div class="photo" data-tone="4" style="display:grid;height:150px;place-items:center" role="img" aria-label="A bag of coffee"><svg width="72" height="104" viewBox="0 0 72 104"><path d="M8 14 14 4h44l6 10v84a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#2c2520"/><path d="M8 14h56" stroke="#fff" stroke-opacity=".25"/><rect x="18" y="38" width="36" height="42" rx="2" fill="#f3ece2"/><path d="M24 48h24M24 55h16" stroke="#2c2520" stroke-width="2.5"/></svg></div>`,
		},
	],
};

const SITE_SHELL: Parts[number] = {
	name: "Page",
	about:
		"`.wrap` keeps the width. `.site-top`, then a `.display` headline with a `.lead`, `.section`s and `.site-foot`. " +
		"The good screens show it whole.",
	states: [],
};

const BOARD: Parts[number] = {
	name: "Board",
	about: "Work that moves from step to step. A `.board` of columns with `.card`s; `aria-current` on the open one.",
	states: [
		{
			label: "Cards",
			html: `<div class="board"><section><h3>To check</h3><a href="#" class="card" aria-current="true"><div class="strong cut">Gazelle Orange C7</div><div class="small muted">Lights go out over bumps</div><div class="row"><span class="status warn">Friday</span></div></a></section><section><h3>Ready</h3><a href="#" class="card"><div class="strong cut">Koga Miyata</div><div class="small muted">Wheel trued</div></a></section></div>`,
		},
	],
};

export const PARTS: Parts = [SHELL, BUTTON, FIELD, SWITCHES, STATUS, TABLE, BOARD, CHART, WRONG];
export const PHONE_PARTS: Parts = [PHONE_SHELL, BUTTON, GROUP, FIELD, SWITCHES, STATUS, CHART, WRONG];
export const SITE_PARTS: Parts = [SITE_SHELL, BUTTON, PHOTO, FIELD, SWITCHES, STATUS, CHART, WRONG];
