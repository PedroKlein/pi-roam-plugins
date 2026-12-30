// Finished screens of each starter: what a drawing should come up to, and the markup to begin from.
import type { System } from "../share/looks.ts";

type Screens = System["screens"];

const icon = (name: string): string => `<i data-icon="${name}"></i>`;

const link = (name: string, text: string, more = "", isHere = false): string =>
	`<a href="#"${isHere ? ' aria-current="page"' : ""}>${icon(name)}${text}${more === "" ? "" : `<span class="count">${more}</span>`}</a>`;

const avatar = (name: string, tone: number): string => {
	const letters = name
		.split(" ")
		.map((word) => word[0] ?? "")
		.join("")
		.slice(0, 2);

	return `<span class="avatar" data-tone="${String(tone)}">${letters}</span>`;
};

const tallySide = (here: string): string => {
	const at = (name: string, text: string, more = ""): string => link(name, text, more, text === here);

	return `<aside class="side" data-name="Sidebar">
<div class="brand"><span class="logo">T</span><span class="grow cut">Tally</span>${icon("chevrons-up-down")}</div>
<nav class="nav">${at("house", "Overview")}${at("file-text", "Invoices", "38")}${at("users", "Customers")}${at("receipt-text", "Expenses")}${at("landmark", "Bank", "4")}</nav>
<div><div class="nav-title">Reports</div><nav class="nav">${at("chart-line", "Cash flow")}${at("percent", "VAT")}${at("folder", "Year end")}</nav></div>
<nav class="nav side-foot">${at("settings", "Settings")}${at("circle-help", "Help")}</nav>
</aside>`;
};

const invoice = (
	no: string,
	who: string,
	about: string,
	tone: number,
	due: string,
	status: string,
	amount: string,
): string =>
	`<tr><td class="num muted">${no}</td><td><div class="row gap-3">${avatar(who, tone)}<div><div class="strong">${who}</div><small class="muted">${about}</small></div></div></td><td>${due}</td><td>${status}</td><td class="right strong">${amount}</td></tr>`;

const PAID = '<span class="status good">Paid</span>';
const LATE = '<span class="status bad">12 days late</span>';
const SENT = '<span class="status main">Sent</span>';
const DRAFT = '<span class="status">Draft</span>';

const ROWS = [
	invoice("1048", "Marta Lindqvist", "Kitchen, second payment", 2, "14 Jun", SENT, "€8,400.00"),
	invoice("1047", "Oduya Architects", "Site drawings, May", 6, "11 Jun", SENT, "€3,120.00"),
	invoice("1046", "Bakery Sol", "Counter and shelves", 3, "28 May", LATE, "€2,675.50"),
	invoice("1045", "Henrik Vaal", "Stairs, oak", 5, "26 May", PAID, "€5,980.00"),
	invoice("1044", "Northside School", "Eleven classroom doors", 4, "22 May", PAID, "€12,310.00"),
];

const face = (letters: string, tone: number, size = ""): string =>
	`<span class="avatar${size}" data-tone="${String(tone)}">${letters}</span>`;

const RUBEN = face("RB", 2, " small");
const MO = face("MO", 5, " small");

const job = (bike: string, what: string, who: string, time: string, status = "", isOpen = false): string =>
	`<a href="#" class="card"${isOpen ? ' aria-current="true"' : ""} data-name="${bike}"><div class="strong cut">${bike}</div><div class="small muted">${what}</div><div class="row">${status}<span class="spacer"></span><span class="muted">${time}</span>${who}</div></a>`;

const lane = (title: string, count: string, jobs: string): string =>
	`<section data-name="${title}"><header class="row"><h2 style="font-size:var(--text)">${title}</h2><span class="tag">${count}</span></header>${jobs}</section>`;

const person = (
	name: string,
	letters: string,
	tone: number,
	pass: string,
	status: string,
	when: string,
	isOpen = false,
): string =>
	`<a href="#" data-name="${name}"${isOpen ? ' aria-current="true"' : ""}>${face(letters, tone)}<div class="grow"><div class="strong cut">${name}</div><small class="muted">${pass}</small></div>${status}<small class="muted num" style="width:48px;text-align:right">${when}</small></a>`;

export const WORK_SCREENS: Screens = [
	{
		title: "Overview",
		width: 1280,
		height: 860,
		html: `<div class="app">${tallySide("Overview")}
<div class="main-col">
<header class="top"><div class="input" style="max-width:320px" data-name="Search">${icon("search")}<input placeholder="Search invoices and customers"><span class="kbd">/</span></div><span class="spacer"></span><button class="btn icon quiet" aria-label="Notifications">${icon("bell")}</button>${avatar("Ines Prado", 4)}</header>
<main class="body">
<div class="page-head"><div><h1>Good morning, Ines</h1><p>One invoice is late, and two bank payments wait to be matched.</p></div><button class="btn" data-name="Period">${icon("calendar")}Last 6 months</button><button class="btn main" data-name="New invoice">${icon("plus")}New invoice</button></div>
<section class="panel stats" data-name="Key numbers">
<div class="stat"><span>In the bank</span><span class="value">€48,215.60</span><span class="delta good">${icon("arrow-up-right")}€6,130 this month</span></div>
<div class="stat"><span>Waiting for</span><span class="value">€14,195.50</span><span class="delta">4 invoices</span></div>
<div class="stat"><span>Late</span><span class="value">€2,675.50</span><span class="delta bad">1 invoice, 12 days</span></div>
<div class="stat"><span>VAT to set aside</span><span class="value">€5,902.00</span><span class="delta">Due 20 July</span></div>
</section>
<div class="split">
<section class="panel" data-name="Money in and out"><header class="panel-head"><h2 class="grow">Money in and out</h2><div class="legend"><span>In</span><span>Out</span></div></header><div class="panel-body"><div class="chart" data-chart="bar" data-series="18200,21400,16900,24800,22100,26300;12100,13900,15200,14100,16800,15400" data-labels="Jan,Feb,Mar,Apr,May,Jun"></div></div></section>
<section class="panel" data-name="To do"><header class="panel-head"><h2 class="grow">To do</h2><span class="tag">3</span></header><div class="list">
<a href="#"><span class="tile">${icon("mail-warning")}</span><div class="grow"><div class="strong">Remind Bakery Sol</div><small class="muted">€2,675.50, 12 days late</small></div>${icon("chevron-right")}</a>
<a href="#"><span class="tile">${icon("link-2")}</span><div class="grow"><div class="strong">Match 2 payments</div><small class="muted">From Tuesday and today</small></div>${icon("chevron-right")}</a>
<a href="#"><span class="tile">${icon("receipt")}</span><div class="grow"><div class="strong">Add a receipt</div><small class="muted">Timber, €412.80</small></div>${icon("chevron-right")}</a>
</div></section>
</div>
<section class="panel" data-name="Latest invoices"><header class="panel-head"><h2 class="grow">Latest invoices</h2><a class="link" href="#">See all 38</a></header><table class="table"><tbody>${ROWS.slice(0, 3).join("")}</tbody></table></section>
</main></div></div>`,
	},
	{
		title: "Invoices",
		width: 1280,
		height: 860,
		html: `<div class="app">${tallySide("Invoices")}
<div class="main-col">
<header class="top"><nav class="crumbs"><a href="#">Tally</a>${icon("chevron-right")}<span aria-current="page">Invoices</span></nav><span class="spacer"></span><button class="btn quiet">${icon("download")}Export</button><button class="btn main" data-name="New invoice">${icon("plus")}New invoice</button></header>
<main class="body gap-4">
<nav class="tabs" data-name="Which invoices"><a href="#" aria-current="page">All <span class="tag">38</span></a><a href="#">Waiting <span class="tag">4</span></a><a href="#">Late <span class="tag bad">1</span></a><a href="#">Drafts</a></nav>
<div class="row"><div class="input" style="width:280px" data-name="Find an invoice">${icon("search")}<input placeholder="Customer, number or amount"></div><button class="btn">${icon("list-filter")}Filter</button><span class="spacer"></span><small class="muted">Newest first</small></div>
<section class="panel" data-name="Invoices"><table class="table"><thead><tr><th style="width:80px">No.</th><th>Customer</th><th>Due</th><th>Status</th><th class="right">Amount</th></tr></thead><tbody>${ROWS.join("")}${invoice("1043", "Anton Reyes", "Garden fence", 1, "19 May", PAID, "€1,845.00")}${invoice("1042", "Marta Lindqvist", "Kitchen, first payment", 2, "12 May", PAID, "€8,400.00")}${invoice("1041", "Café Linden", "Window bench", 3, "Not set", DRAFT, "€960.00")}</tbody></table><footer class="panel-foot"><span class="grow">1 to 8 of 38</span><button class="btn small" disabled>Back</button><button class="btn small">Next</button></footer></section>
</main></div></div>`,
	},
	{
		title: "Settings",
		width: 1280,
		height: 860,
		html: `<div class="app">${tallySide("Settings")}
<div class="main-col">
<header class="top"><nav class="crumbs"><a href="#">Settings</a>${icon("chevron-right")}<span aria-current="page">Reminders</span></nav></header>
<main class="body"><div style="width:680px;margin-inline:auto" class="stack gap-6">
<div class="page-head"><div><h1>Reminders</h1><p>Tally writes to customers for you when an invoice isn’t paid in time.</p></div></div>
<section class="panel" data-name="When to remind"><div class="list">
<label><div class="grow"><div class="strong">Send reminders</div><small class="muted">Never on weekends or public holidays</small></div><input type="checkbox" class="switch" checked></label>
<label><div class="grow"><div class="strong">Tell me first</div><small class="muted">You get a day to stop each one</small></div><input type="checkbox" class="switch"></label></div></section>
<section class="stack gap-3"><h2>Which tone</h2><div class="grid cols-2">
<label class="choice"><input type="radio" name="tone" checked><span><span class="strong">Friendly</span><br><small class="muted">“Could it be that this one slipped through?”</small></span></label>
<label class="choice"><input type="radio" name="tone"><span><span class="strong">Formal</span><br><small class="muted">“Our records show an unpaid balance.”</small></span></label></div></section>
<div class="grid cols-2"><label class="field"><span>First reminder</span><select><option>3 days after it is due</option></select></label><label class="field"><span>Then every</span><select><option>7 days, 3 times</option></select></label></div>
<label class="field" data-name="Reply address"><span>Replies go to</span><input value="ines@lindenwood" aria-invalid="true"><span class="error">${icon("circle-alert")}This address has no ending, such as “.com”.</span></label>
<div class="row"><button class="btn main">Save changes</button><button class="btn quiet">Discard</button></div>
</div></main></div></div>`,
	},
	{
		title: "Board with details",
		width: 1440,
		height: 900,
		html: `<div class="app with-details"><aside class="side"><div class="brand"><span class="logo">S</span>Spoke &amp; Sons</div><nav class="nav">${link("calendar-days", "Today", "11", true)}${link("bike", "Bikes")}${link("users", "Customers")}${link("package", "Parts", "3")}${link("receipt", "Bills")}</nav><nav class="nav side-foot">${link("settings", "Settings")}</nav></aside><div class="main-col"><header class="top"><button class="btn icon small quiet" aria-label="Day before">${icon("chevron-left")}</button><h1 style="font-size:var(--text-l)">Thursday 12 June</h1><button class="btn icon small quiet" aria-label="Day after">${icon("chevron-right")}</button><span class="spacer"></span><button class="btn main">${icon("plus")}New repair</button></header><main class="body"><div class="notice warn">${icon("clock")}<div class="grow"><span class="strong">Ruben has 4 h 30 of work and leaves at 15:00.</span> Move one repair to Mo, or to Friday.</div><button class="btn small">Move one</button></div><div class="board">${lane("To check", "3", job("Gazelle Orange C7", "Lights go out over bumps", RUBEN, "30 min") + job("Batavus Finez", "Yearly service", MO, "1 h 15") + job("Child's Puky 16″", "Chain falls off", MO, "20 min"))}${lane("Waiting for parts", "2", job("Trek Domane AL 4", "Rear shifter, 105", RUBEN, "1 h", '<span class="status warn">Friday</span>') + job("Brompton M6L", "Hub gear cable", RUBEN, "1 h", '<span class="status good">Came in</span>'))}${lane("On the stand", "2", job("VanMoof S3", "Motor cuts out uphill", RUBEN, "2 h", '<span class="status bad">Due 15:00</span>', true) + job("Cube Kathmandu", "New brake pads, bleed", MO, "1 h", '<span class="status">Due 17:00</span>'))}${lane("Ready", "4", job("Koga Miyata", "Wheel trued", MO, "Called") + job("Specialized Sirrus", "Two new tyres", RUBEN, "Called") + job("Canyon Grail CF", "Headset replaced", RUBEN, "Not called") + job("Sparta M8b", "Battery contact cleaned", MO, "Called"))}</div></main></div><aside class="details" data-name="Repair 2291"><header class="panel-head"><h2 class="grow">Repair 2291</h2><button class="btn icon small quiet" aria-label="Close">${icon("x")}</button></header><div class="panel-body"><div><h1 style="font-size:20px">VanMoof S3</h1><p class="muted">Motor cuts out uphill, after about ten minutes</p></div><div class="row gap-3">${face("HV", 3)}<div class="grow"><div class="strong">Hanneke Verschoor-Blok</div><small class="muted">Picks it up today at 15:00</small></div><button class="btn small">${icon("phone")}Call</button></div><div class="line"></div><h3>Work</h3><div class="stack gap-3"><label class="check"><input type="checkbox" checked>Read the error log</label><label class="check"><input type="checkbox" checked>Check the battery contacts</label><label class="check"><input type="checkbox">Replace the torque sensor</label><label class="check"><input type="checkbox">Ride up the bridge twice</label></div><div class="line"></div><div><div class="pair"><span>Torque sensor</span><span>€89.00</span></div><div class="pair"><span>Work, 2 h</span><span>€130.00</span></div><div class="pair total"><span>Together</span><span>€219.00</span></div></div><div class="notice">${icon("message-square")}<div class="grow">She agreed to anything below €250.</div></div></div><footer><button class="btn main wide">Mark as ready</button></footer></aside></div>`,
	},
	{
		title: "Tablet on a counter",
		width: 1180,
		height: 820,
		html: `<style>:root{--text:16px;--text-s:15px;--text-xs:13px;--text-l:20px;--title:30px;--control:48px;--list-row:68px}</style><div class="app no-side"><div class="main-col"><header class="top" style="height:72px"><span class="logo">G</span><b>Granite Hall</b><span class="spacer"></span><span class="muted num">Tuesday 18:12</span>${face("NO", 5)}</header><main class="body gap-4"><div class="row gap-3"><div class="input grow">${icon("search")}<input placeholder="Name, email or card number"></div><button class="btn">${icon("scan-line")}Scan a card</button></div><section class="panel" style="flex:1;overflow:hidden" data-name="Arrivals"><header class="panel-head"><h2 class="grow">At the door</h2><small class="muted">64 of 120 inside</small></header><div class="list">${person("Amara Diallo", "AD", 3, "Monthly pass", '<span class="status warn">Pass ends today</span>', "18:12", true)}${person("Tobias Krogh-Andersen", "TK", 2, "10 visits, 4 left", '<span class="status good">Inside</span>', "18:09")}${person("Lea Marchetti", "LM", 4, "First visit", '<span class="status bad">Waiver missing</span>', "18:07")}${person("Jun Watanabe", "JW", 6, "Yearly pass", '<span class="status good">Inside</span>', "18:01")}${person("Priya Nair", "PN", 5, "Yearly pass", '<span class="status good">Inside</span>', "17:58")}${person("Oskar Lind", "OL", 1, "Day ticket", '<span class="status good">Inside</span>', "17:55")}${person("Nadia Haddad", "NH", 3, "Course, Tuesdays", '<span class="status good">Inside</span>', "17:49")}</div></section></main></div>
<aside class="details" data-name="Amara Diallo"><div class="panel-body" style="padding:24px"><div class="row gap-3"><span class="avatar large" data-tone="3" style="width:64px;height:64px;font-size:20px">AD</span><div class="grow"><h1 style="font-size:24px">Amara Diallo</h1><span class="muted">Member since March 2027</span></div></div><div class="notice warn">${icon("calendar-clock")}<div class="grow"><div class="strong">Her pass ends today</div>She can climb tonight. Ask if she wants another month.</div></div><div><div class="pair"><span>Pass</span><span>Monthly, €58</span></div><div class="pair"><span>Waiver</span><span>Signed 4 March</span></div><div class="pair"><span>Rope test</span><span>Passed, lead</span></div><div class="pair"><span>Visits this month</span><span>9</span></div></div><h2>Rent today</h2><div class="stack gap-3"><label class="row"><input type="checkbox" checked><span class="grow">Shoes, size 39</span><span class="num">€5.00</span></label><label class="row"><input type="checkbox"><span class="grow">Harness</span><span class="num">€4.00</span></label><label class="row"><input type="checkbox"><span class="grow">Chalk bag</span><span class="num">€2.00</span></label></div></div><footer style="padding:20px 24px"><button class="btn main wide" style="height:60px">Check in, €5.00</button><button class="btn wide">Renew for a month, €58.00</button></footer></aside></div>`,
	},
];

const STATUS_BAR = `<div class="phone-status"><span>9:41</span>${icon("signal")}${icon("wifi")}${icon("battery-full")}</div>`;

export const PHONE_SCREENS: Screens = [
	{
		title: "Today",
		width: 390,
		height: 844,
		html: `<div class="phone">${STATUS_BAR}
<main class="phone-body">
<header class="row"><div class="grow"><small class="muted">Friday 12 June</small><h1>Aletsch traverse</h1></div>${avatar("Ines Prado", 4)}</header>
<section class="panel" style="overflow:hidden" data-name="Next stage"><div class="photo" data-tone="6" style="height:150px;border-radius:0"><span class="tag" style="position:absolute;left:12px;bottom:12px;background:var(--surface);color:var(--ink)">Day 2 of 4</span></div><div class="panel-body stack gap-3"><div class="row"><div class="grow"><h2>Alder Hut to Ridge House</h2><small class="muted">Leave by 8:30 to miss the rain</small></div></div>
<div class="row gap-6 num"><span class="row gap-1">${icon("route")}<b class="strong">11.4 km</b></span><span class="row gap-1">${icon("mountain")}<b class="strong">840 m</b></span><span class="row gap-1">${icon("clock")}<b class="strong">5 h 10</b></span></div>
<button class="btn main wide" data-name="Start stage">Start this stage</button></div></section>
<h3 class="group-title">Tonight</h3>
<section class="group" data-name="Tonight"><a href="#"><span class="tile main">${icon("bed-double")}</span><div class="grow"><div class="strong">Ridge House</div><small class="muted">2 beds, dinner at 18:30</small></div>${icon("chevron-right")}</a><a href="#"><span class="tile">${icon("cloud-rain")}</span><div class="grow"><div class="strong">Rain from 14:00</div><small class="muted">12° at the pass, wind 30 km/h</small></div>${icon("chevron-right")}</a><a href="#"><span class="tile">${icon("users")}</span><div class="grow"><div class="strong">Jon and Mei</div><small class="muted">20 minutes behind you</small></div>${icon("chevron-right")}</a></section>
</main>
<nav class="tabbar" data-name="Tabs"><a href="#" aria-current="page">${icon("compass")}Today</a><a href="#">${icon("map")}Map</a><a href="#">${icon("tickets")}Bookings</a><a href="#">${icon("circle-user")}You</a></nav></div>`,
	},
	{
		title: "Pay",
		width: 390,
		height: 844,
		html: `<div class="phone">${STATUS_BAR}
<header class="phone-bar"><button class="btn icon" aria-label="Back">${icon("chevron-left")}</button><h2>Check and pay</h2><span style="width:24px"></span></header>
<main class="phone-body">
<section class="group" data-name="Booking"><div><div class="photo" data-tone="3" style="width:64px;height:64px;border-radius:10px"></div><div class="grow"><div class="strong">Ridge House</div><small class="muted">Sat 13 to Sun 14 June<br>2 beds in a room of 6</small></div></div></section>
<section class="group" data-name="Price"><div style="display:block"><div class="pair"><span>2 beds, 1 night</span><span>€76.00</span></div><div class="pair"><span>Dinner and breakfast, 2</span><span>€58.00</span></div><div class="pair"><span>Member, 10% off beds</span><span>−€7.60</span></div><div class="pair total"><span>Total</span><span>€126.40</span></div></div></section>
<h3 class="group-title">Pay with</h3>
<section class="group" data-name="Pay with"><label><span class="tile">${icon("credit-card")}</span><div class="grow"><div class="strong">Card ending 4417</div><small class="muted">Expires 09/28</small></div><input type="radio" name="pay" checked></label><label><span class="tile">${icon("wallet")}</span><div class="grow strong">Pay at the hut</div><input type="radio" name="pay"></label></section>
<p class="small muted row" style="align-items:flex-start">${icon("calendar-check")}Free to cancel until Thursday 18:00. After that the hut keeps one night.</p>
</main>
<footer class="phone-foot"><button class="btn main" data-name="Pay">Pay €126.40</button></footer></div>`,
	},
];

const siteTop = `<header class="wrap site-top" data-name="Top"><a class="row strong" href="#" style="font-size:19px;letter-spacing:-.02em"><span class="logo">T</span>Tally</a><nav><a href="#">What it does</a><a href="#">Prices</a><a href="#">For accountants</a><a href="#">Help</a></nav><a class="btn quiet" href="#">Sign in</a><a class="btn main" href="#">Try it free</a></header>`;

export const SITE_SCREENS: Screens = [
	{
		title: "Landing page",
		width: 1280,
		height: 1476,
		html: `${siteTop}
<section class="wrap" style="padding:72px 0 0"><div style="max-width:780px" class="stack gap-6"><h1 class="display">Get paid without asking twice.</h1><p class="lead" style="max-width:56ch">Tally sends your invoices, reminds the people who forget, and tells you what is left after tax. Made for workshops of one to twenty.</p><div class="row gap-3"><a class="btn main" href="#" data-name="Main button">Send your first invoice</a><a class="btn quiet" href="#">See a real one ${icon("arrow-right")}</a></div></div>
<figure class="panel" style="margin-top:64px;box-shadow:var(--shadow-3);overflow:hidden;border-radius:16px;font-size:14px" data-name="The product"><div class="stats" style="border-bottom:1px solid var(--line)"><div class="stat" style="padding:24px"><span>In the bank</span><span class="value">€48,215.60</span><span class="delta good">${icon("arrow-up-right")}€6,130 this month</span></div><div class="stat" style="padding:24px"><span>Waiting for</span><span class="value">€14,195.50</span><span class="delta">4 invoices</span></div><div class="stat" style="padding:24px"><span>Yours after tax</span><span class="value">€36,480.00</span><span class="delta">Since January</span></div></div><div style="padding:24px"><div class="chart" style="height:230px" data-chart="area" data-series="18,21,19,26,24,31,29,34,38,36,43,48" data-labels="Jul,Aug,Sep,Oct,Nov,Dec,Jan,Feb,Mar,Apr,May,Jun" data-unit="k"></div></div></figure></section>
<section class="wrap section"><div class="grid" style="grid-template-columns:1fr 1.7fr;gap:64px"><h2>Less paper, more work on the bench.</h2><div class="stack gap-6">
<div class="row gap-4" style="align-items:flex-start">${icon("bell-ring")}<div><h3>Reminders that stay polite</h3><p class="muted">Customers hear from you three days after an invoice is due, never on a Sunday. Most pay the same day.</p></div></div><div class="line"></div>
<div class="row gap-4" style="align-items:flex-start">${icon("link-2")}<div><h3>Payments find their invoice</h3><p class="muted">Tally reads your bank account and ticks off what came in. You look at the two it isn’t sure of.</p></div></div><div class="line"></div>
<div class="row gap-4" style="align-items:flex-start">${icon("piggy-bank")}<div><h3>Tax, set aside</h3><p class="muted">You always see what is yours to spend, and what belongs to the tax office in July.</p></div></div></div></div></section>
<footer class="wrap site-foot row"><span class="grow">Tally, Lindenwood 4, Utrecht</span><a href="#">Privacy</a><span style="width:16px"></span><a href="#">Contact</a></footer>`,
	},
	{
		title: "Product page",
		width: 1280,
		height: 900,
		html: `<header class="wrap site-top" data-name="Top"><a class="strong" href="#" style="font-family:var(--font-display);font-size:23px;letter-spacing:-.03em">Fjordline</a><nav><a href="#" aria-current="page">Jackets</a><a href="#">Trousers</a><a href="#">Packs</a><a href="#">Repairs</a></nav><button class="btn quiet icon" aria-label="Search">${icon("search")}</button><button class="btn quiet icon" aria-label="Bag, 1 thing">${icon("shopping-bag")}</button></header>
<main class="wrap grid" style="grid-template-columns:1.25fr 1fr;gap:64px;padding-top:12px">
<div class="grid" style="grid-template-columns:84px 1fr;gap:16px" data-name="Pictures"><div class="stack gap-3"><div class="photo" data-tone="6" style="height:100px;outline:2px solid var(--ink);outline-offset:2px"></div><div class="photo" data-tone="1" style="height:100px"></div><div class="photo" data-tone="3" style="height:100px"></div></div><div class="photo" data-tone="6" style="height:700px"></div></div>
<div class="stack gap-6" style="padding-top:8px"><div><nav class="crumbs small"><a href="#">Jackets</a>${icon("chevron-right")}<span>Rain</span></nav><h1 style="font-family:var(--font-display);margin:12px 0 8px">Skarv rain jacket</h1><div class="row gap-3"><span class="price">€289</span><span class="row gap-1 small muted">${icon("star")}4.7 from 312 people</span></div></div>
<p class="muted">Three layers, 390 grams, and a hood that turns with your head. Dry for ten hours in our rain room, and repaired free for as long as you own it.</p>
<div class="stack gap-3" data-name="Colour"><div class="small"><b class="strong">Colour:</b> Deep fjord</div><div class="row gap-3"><span style="width:34px;height:34px;border-radius:50%;background:#2e4a66;outline:2px solid var(--ink);outline-offset:3px"></span><span style="width:34px;height:34px;border-radius:50%;background:#59634a"></span><span style="width:34px;height:34px;border-radius:50%;background:#c1572f"></span></div></div>
<div class="stack gap-3" data-name="Size"><div class="row small"><b class="strong grow">Size</b><a class="muted" href="#" style="text-decoration:underline">Find yours</a></div><div class="row"><button class="chip">XS</button><button class="chip">S</button><button class="chip" aria-pressed="true">M</button><button class="chip">L</button><button class="chip" style="color:var(--ink-3);text-decoration:line-through">XL</button></div></div>
<button class="btn main wide" data-name="Add to bag">Add to bag</button>
<div class="stack gap-3 small muted"><span class="row">${icon("truck")}At your door on Tuesday, free</span><span class="row">${icon("undo-2")}60 days to send it back</span></div></div></main>`,
	},
];

const deploy = (
	what: string,
	by: string,
	tone: number,
	where: string,
	status: string,
	took: string,
	when: string,
): string =>
	`<tr><td><div class="row gap-3">${icon("git-commit-horizontal")}<span class="strong cut" style="max-width:300px">${what}</span></div></td><td><span class="row">${avatar(by, tone).replace("avatar", 'avatar" style="width:22px;height:22px;font-size:11px')}${by}</span></td><td><span class="tag mono">${where}</span></td><td>${status}</td><td class="right mono muted">${took}</td><td class="right muted">${when}</td></tr>`;

const POWER = [
	5.9, 6.1, 6.4, 5.7, 6, 6.2, 0, 5.8, 6.3, 6.1, 5.5, 5.9, 6, 6.4, 6.2, 5.8, 5.6, 6.1, 3.1, 6, 5.9, 6.3, 0, 6.2, 5.7,
	5.9, 6.1, 6, 5.8, 6.4, 3.8, 6.2, 5.6, 5.9, 6.3, 6, 5.8, 6.1, 6.2, 5.7,
];

const TROUBLE: Readonly<Record<string, readonly [string, string]>> = {
	K07: ["bad", "Stopped"],
	K19: ["warn", "Slowed"],
	K23: ["", "Service"],
	K31: ["warn", "Slowed"],
};

const turbine = (power: number, at: number): string => {
	const name = `K${String(at + 1).padStart(2, "0")}`;
	const [tone, word] = TROUBLE[name] ?? ["", ""];

	return `<button data-name="${name}" class="t ${tone}"${name === "K07" ? ' aria-pressed="true"' : ""}><span class="row"><b>${name}</b><span class="spacer"></span><span>${word}</span></span><span class="num v">${power.toFixed(1)}<small> MW</small></span><span class="progress"><span style="display:block;width:${String(Math.round((power / 6.6) * 100))}%"></span></span></button>`;
};

const alarm = (tone: string, word: string, what: string, more: string, when: string): string =>
	`<div data-name="${what}"><span class="status ${tone}">${word}</span><div class="grow"><div class="strong cut">${what}</div><small class="muted">${more}</small></div><small class="faint num">${when}</small></div>`;

export const CONSOLE_SCREENS: Screens = [
	{
		title: "Service",
		width: 1280,
		height: 860,
		html: `<div class="app"><aside class="side" data-name="Sidebar"><div class="brand"><span class="logo">R</span><span class="grow cut">relay / production</span>${icon("chevrons-up-down")}</div><nav class="nav">${link("layout-grid", "Services", "12", true)}${link("rocket", "Deployments")}${link("scroll-text", "Logs")}${link("activity", "Alerts", "2")}${link("database", "Databases")}</nav><div><div class="nav-title">Network</div><nav class="nav">${link("globe", "Domains")}${link("shield", "Access")}${link("key-round", "Secrets")}</nav></div><nav class="nav side-foot">${link("settings", "Settings")}</nav></aside>
<div class="main-col"><header class="top"><nav class="crumbs"><a href="#">Services</a>${icon("chevron-right")}<span aria-current="page">checkout-api</span></nav><span class="status good">Healthy</span><span class="spacer"></span><button class="btn">${icon("undo-2")}Roll back</button><button class="btn main" data-name="Deploy">${icon("rocket")}Deploy</button></header>
<main class="body gap-4"><section class="panel stats" data-name="Now"><div class="stat"><span>Requests</span><span class="value">1,284<small class="muted"> /s</small></span><div class="chart spark" data-chart="spark" data-series="820,860,840,910,980,960,1040,1120,1080,1190,1240,1284"></div></div><div class="stat"><span>Slowest 1 in 100</span><span class="value">212<small class="muted"> ms</small></span><div class="chart spark" data-chart="spark" data-series="180,176,190,184,240,310,260,230,220,214,216,212"></div></div><div class="stat"><span>Failed</span><span class="value">0.04<small class="muted"> %</small></span><div class="chart spark" data-chart="spark" data-series="3,2,3,2,9,14,8,4,3,4,3,4"></div></div><div class="stat"><span>Memory</span><span class="value">1.8<small class="muted"> of 4 GB</small></span><div class="chart spark" data-chart="spark" data-series="14,14,15,15,16,15,16,17,17,17,18,18"></div></div></section>
<section class="panel" data-name="Response time"><header class="panel-head"><h2 class="grow">Response time</h2><div class="legend"><span>Slowest 1 in 100</span><span>Half are faster than</span></div><div class="segment"><button aria-pressed="true">1 h</button><button>24 h</button><button>7 d</button></div></header><div class="panel-body"><div class="chart" data-chart="line" data-series="182,178,190,184,196,240,318,290,248,230,222,214,218,212;64,62,66,63,65,71,84,80,72,68,66,65,66,64" data-labels="13:05,13:10,13:15,13:20,13:25,13:30,13:35,13:40,13:45,13:50,13:55,14:00,14:05,14:10" data-unit=" ms"></div></div></section>
<section class="panel" data-name="Deployments"><header class="panel-head"><h2 class="grow">Deployments</h2><a class="link" href="#">All</a></header><table class="table"><thead><tr><th>Change</th><th>By</th><th>Commit</th><th>Status</th><th class="right">Took</th><th class="right">When</th></tr></thead><tbody>${deploy("Retry card payments once", "Mei Tan", 2, "4f1c9ae", '<span class="status good">Live</span>', "1m 48s", "13:41")}${deploy("Read prices from the cache", "Jon Arden", 6, "b07d233", '<span class="status bad">Rolled back</span>', "2m 02s", "13:28")}${deploy("Add the order’s currency to logs", "Mei Tan", 2, "91ee0c4", '<span class="status">Replaced</span>', "1m 51s", "11:06")}</tbody></table></section></main></div></div>`,
	},
	{
		title: "Logs",
		width: 1280,
		height: 860,
		html: `<div class="app"><aside class="side" data-name="Sidebar"><div class="brand"><span class="logo">R</span><span class="grow cut">relay / production</span>${icon("chevrons-up-down")}</div><nav class="nav">${link("layout-grid", "Services", "12")}${link("rocket", "Deployments")}${link("scroll-text", "Logs", "", true)}${link("activity", "Alerts", "2")}${link("database", "Databases")}</nav></aside>
<div class="main-col"><header class="top"><div class="input" data-name="Query" style="max-width:560px">${icon("search")}<input class="mono" value="service:checkout-api level:error"></div><button class="btn">${icon("clock")}Last 15 minutes</button><span class="spacer"></span><button class="btn">${icon("pause")}Pause</button></header>
<div class="split" style="flex:1;min-height:0;gap:0;grid-template-columns:minmax(0,1fr) 380px;align-items:stretch"><div class="mono" data-name="Lines" style="padding:12px 0;line-height:30px;overflow:hidden">${[
			["14:09:58.214", "bad", "error", "card declined by the bank: insufficient_funds"],
			["14:09:57.902", "", "info ", "POST /orders 201 in 148 ms"],
			["14:09:57.411", "", "info ", "GET /prices/eu 200 in 12 ms (cache)"],
			["14:09:55.087", "warn", "warn ", "payment took 2.1 s, retrying once"],
			["14:09:54.630", "", "info ", "POST /orders 201 in 161 ms"],
			["14:09:51.248", "bad", "error", "timeout after 3,000 ms: bank-gateway"],
			["14:09:50.773", "", "info ", "GET /health 200 in 1 ms"],
			["14:09:48.119", "", "info ", "POST /orders 201 in 139 ms"],
		]
			.map(
				([time, tone, level, text], at) =>
					`<div class="cut" style="padding:0 24px;${at === 5 ? "background:var(--selected)" : ""}"><span class="${at === 5 ? "muted" : "faint"}">${String(time)}</span>  <span style="color:var(--${tone === "" ? "ink-3" : `${String(tone)}-text`})">${String(level)}</span>  ${String(text)}</div>`,
			)
			.join(
				"",
			)}</div><aside data-name="Details" style="border-left:1px solid var(--line);background:var(--surface);padding:20px" class="stack gap-4"><div class="row"><span class="status bad">Error</span><span class="spacer"></span><button class="btn icon small quiet" aria-label="Close">${icon("x")}</button></div><h2>Timeout after 3,000 ms</h2><p class="muted">The bank gateway didn’t answer. The order was kept and will be tried again at 14:14.</p><div><div class="pair"><span>Service</span><span>checkout-api</span></div><div class="pair"><span>Order</span><span class="mono">ord_81K2</span></div><div class="pair"><span>Seen</span><span>14 times today</span></div></div><button class="btn">${icon("route")}Follow this request</button></aside></div></div></div>`,
	},
	{
		title: "Forty things at once",
		width: 1680,
		height: 1050,
		html: `<style>.farm{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:8px}.t{display:flex;flex-direction:column;gap:6px;padding:10px 12px;text-align:left;border:1px solid var(--line);border-radius:var(--corner-s);background:var(--surface);font-size:var(--text-xs);color:var(--ink-2)}.t b{color:var(--ink)}.t .v{font-size:var(--text-l);font-weight:600;color:var(--ink)}.t .v small{font-weight:400;color:var(--ink-2)}.t .progress{height:4px}.t.bad{border-color:var(--bad);background:var(--bad-soft)}.t.bad .row>span:last-child{color:var(--bad-text)}.t.warn{border-color:var(--warn)}.t.warn .row>span:last-child{color:var(--warn-text)}.t[aria-pressed=true]{outline:2px solid var(--ink);outline-offset:1px}</style>
<div class="app with-details"><aside class="side"><div class="brand"><span class="logo">K</span><span class="grow cut">Kattegat North</span>${icon("chevrons-up-down")}</div><nav class="nav">${link("layout-grid", "Farm", "", true)}${link("bell", "Alarms", "3")}${link("wind", "Weather")}${link("wrench", "Service", "2")}${link("ship", "Boats", "1")}${link("file-text", "Shift log")}</nav><div class="side-foot row">${face("SL", 2)}<div class="grow"><div class="strong">Sanne Lund</div><small class="muted">On shift until 07:00</small></div></div></aside>
<div class="main-col"><header class="top"><h1 style="font-size:var(--text-l)">Farm</h1><span class="muted">40 turbines</span><span class="spacer"></span><span class="muted num">Tuesday 14 October, 02:41:08</span><button class="btn">${icon("notebook-pen")}Write in the log</button></header>
<main class="body gap-4"><section class="panel stats" data-name="Now"><div class="stat"><span>Power now</span><span class="value">223.0<small class="muted"> of 264 MW</small></span></div><div class="stat"><span>Wind at 105 m</span><span class="value">11.8<small class="muted"> m/s, west</small></span></div><div class="stat"><span>Running</span><span class="value">38<small class="muted"> of 40</small></span></div><div class="stat"><span>Waves</span><span class="value">1.9<small class="muted"> m, boats stay in</small></span></div></section>
<section data-name="Turbines"><div class="row" style="margin-bottom:12px"><h2 class="grow">Turbines</h2><div class="segment"><button aria-pressed="true">Power</button><button>Wind</button><button>Temperature</button></div></div><div class="farm">${POWER.map(turbine).join("")}</div></section>
<section class="panel" data-name="Power, last 12 hours" style="flex:1;display:flex;flex-direction:column;min-height:240px"><header class="panel-head"><h2 class="grow">Power, last 12 hours</h2><div class="legend"><span>Made</span><span>Expected</span></div></header><div class="panel-body" style="flex:1;min-height:0"><div class="chart" style="height:100%" data-chart="line" data-series="142,151,168,180,196,205,214,221,226,230,228,224,223;140,150,165,182,195,207,216,224,229,233,234,235,236" data-labels="15:00,16:00,17:00,18:00,19:00,20:00,21:00,22:00,23:00,00:00,01:00,02:00,02:41" data-unit=" MW"></div></div></section></main></div>
<aside class="details" data-name="Turbine K07"><header class="panel-head"><h2>K07</h2><span class="status bad">Stopped</span><span class="spacer"></span><button class="btn icon small quiet" aria-label="Close">${icon("x")}</button></header><div class="panel-body" style="flex:none"><div class="notice bad">${icon("thermometer")}<div class="grow"><div class="strong">Gearbox oil at 81°, limit 75°</div>It stopped itself at 02:27. The oil is cooling 1° every 3 minutes.</div></div><div class="chart" style="height:150px" data-chart="line" data-series="62,63,63,65,68,72,76,81,80,78,76" data-labels="01:50,01:55,02:00,02:05,02:10,02:15,02:20,02:27,02:31,02:36,02:41" data-unit="°"></div><div><div class="pair"><span>Oil now</span><span>76°</span></div><div class="pair"><span>Blades</span><span>Turned out of the wind</span></div><div class="pair"><span>Last service</span><span>3 September</span></div><div class="pair"><span>Lost so far</span><span>1.4 MWh</span></div></div><button class="btn main wide">Start again below 65°</button><button class="btn wide">Call the service team</button></div>
<header class="panel-head" style="border-top:1px solid var(--line)"><h2 class="grow">Alarms</h2><a class="link" href="#">All</a></header><div class="list">${alarm("bad", "Stopped", "K07 gearbox oil", "81°, over the limit", "02:27")}${alarm("warn", "Slowed", "K19 blade 2 vibrates", "Held at 50%", "01:52")}${alarm("warn", "Slowed", "K31 generator warm", "Held at 60%", "00:18")}</div></aside></div>`,
	},
];
