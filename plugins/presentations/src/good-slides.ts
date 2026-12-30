// Finished slides to begin from, one for each job a slide has. They use only the look's tokens and the slides' own
// classes, so they fit every look.

export const GOOD_SLIDES = {
	cover: `<section class="slide deep ends"><div></div>
<svg data-name="Night map" viewBox="0 0 1280 720" style="position:absolute;inset:0" fill="none" aria-hidden="true"><g stroke="#fff" stroke-opacity=".13" stroke-width="2"><path d="M680 0v720M820 0v720M940 0v720M1060 0v720M1180 0v720M620 90h660M620 230h660M620 370h660M620 510h660M620 650h660"/></g><path d="M680 650H820V370H1060V230H1180V90" stroke="#ffcf5c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g fill="#ffcf5c"><circle cx="680" cy="650" r="13"/><circle cx="820" cy="370" r="13"/><circle cx="1060" cy="230" r="13"/><circle cx="1180" cy="90" r="13"/></g></svg>
<div style="position:relative;width:720px"><h1 class="huge" data-name="Title">The last bus leaves too early</h1><p class="quiet" data-name="For whom" style="margin-top:28px">A trial for route 9, for the transport committee<br>4 March</p></div></section>`,

	claim: `<section class="slide"><div class="columns wide-right fill"><div style="display:flex;flex-direction:column;justify-content:space-between"><h1 data-name="Claim">Of 100 people who finish work after eleven, 38 walk home</h1><p class="quiet" data-name="Why it matters">The hospital, the bakery and the port all change shift at 23:30. The last bus is at 23:10.</p></div>
<div data-name="Hundred people" style="display:grid;grid-template-columns:repeat(10,1fr);gap:14px;align-content:center;justify-items:center" id="people"></div></div>
<p class="source">Survey at three gates, 412 answers, January</p>
<script>document.getElementById("people").innerHTML=Array.from({length:100},(_,i)=>'<i style="width:40px;height:40px;border-radius:50%;'+(i<38?'background:var(--main,#1f3a5f)':'border:3px solid var(--line-3,#a9afb8)')+'"></i>').join("")</script></section>`,

	chart: `<section class="slide"><h1 data-name="Claim">People still board until one, wherever a bus still runs</h1>
<div class="columns wide-left fill"><div class="chart" data-name="Boardings by hour" data-chart="bar" data-series="212,188,164,151,97,31" data-labels="20:00,21:00,22:00,23:00,0:00,1:00"></div>
<div style="display:flex;flex-direction:column;justify-content:center;gap:36px"><div data-name="After midnight"><b class="number hot">128</b><p class="quiet" style="margin-top:10px">people a night after midnight, on route 4</p></div><div data-name="Route 9 today"><b class="number">0</b><p class="quiet" style="margin-top:10px">on route 9, because there is no bus</p></div></div></div>
<p class="source">Boardings on route 4, mean of 20 weekdays, November</p></section>`,

	steps: `<section class="slide"><h1 data-name="Claim">One more bus an hour, with the drivers we have</h1>
<div class="moments" style="margin:auto 0"><div data-name="23:10"><h2>23:10, as today</h2><p class="quiet" style="margin-top:14px">The regular bus. Nothing changes for anyone.</p></div><div data-name="0:10"><h2>0:10, after the shift</h2><p class="quiet" style="margin-top:14px">Leaves the hospital gate, twenty minutes after most have changed.</p></div><div data-name="1:10"><h2>1:10, the last one</h2><p class="quiet" style="margin-top:14px">Ends at the depot, so the driver goes home from there.</p></div></div></section>`,

	sides: `<section class="slide"><h1 data-name="Claim">What the committee can choose</h1>
<table class="sides" data-name="Choices"><tr><th></th><th>Leave it</th><th>Shared taxis</th><th class="ours">Two late buses</th></tr><tr><td>Gets people home</td><td>62 of 100</td><td>About 80</td><td class="ours">About 90</td></tr><tr><td>Cost a month</td><td>€0</td><td>€14,500</td><td class="ours">€9,200</td></tr><tr><td>Ready by</td><td>Now</td><td>September</td><td class="ours">2 May</td></tr><tr><td>What can go wrong</td><td>Two gates lose staff</td><td>No taxis on Saturdays</td><td class="ours">Empty on Mondays</td></tr></table>
<p class="source">Costs: offers from February. People: our estimate from the survey</p></section>`,

	ask: `<section class="slide main ends"><h1 class="huge" data-name="Ask" style="max-width:11em">Say yes to six months of route 9 after midnight</h1>
<div class="columns topped"><div data-name="March"><h2>4 March</h2><p class="quiet" style="margin-top:8px">You decide on €55,200</p></div><div data-name="May"><h2>2 May</h2><p class="quiet" style="margin-top:8px">The first late bus leaves the hospital</p></div><div data-name="November"><h2>November</h2><p class="quiet" style="margin-top:8px">Under 40 people a night, and we stop it</p></div></div></section>`,
} as const;
