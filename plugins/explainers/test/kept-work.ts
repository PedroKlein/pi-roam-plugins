// An explainer of how an agent's work is kept, drawn from a run recorded with pi-durable 1.12.0.

/** Every save of one run: the tasks there were, and how far each was. */
export const SAVES = [
	{ save: 1, entries: 0, tasks: [] },
	{ save: 2, entries: 1, tasks: [{ id: 9, kind: "generation", state: "pending", step: "prepare" }] },
	{ save: 3, entries: 1, tasks: [{ id: 9, kind: "generation", state: "running", step: "prepare" }] },
	{ save: 4, entries: 2, tasks: [{ id: 9, kind: "generation", state: "running", step: "request" }] },
	{
		save: 5,
		entries: 3,
		tasks: [
			{ id: 9, kind: "generation", state: "waiting", step: "tools" },
			{ id: 12, kind: "tool", state: "pending", step: "call" },
		],
	},
	{
		save: 6,
		entries: 3,
		tasks: [
			{ id: 9, kind: "generation", state: "waiting", step: "tools" },
			{ id: 12, kind: "tool", state: "running", step: "call" },
		],
	},
	{
		save: 7,
		entries: 3,
		tasks: [
			{ id: 9, kind: "generation", state: "waiting", step: "tools" },
			{ id: 12, kind: "tool", state: "running", step: "execute" },
		],
	},
	{
		save: 8,
		entries: 4,
		tasks: [
			{ id: 9, kind: "generation", state: "waiting", step: "tools" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
		],
	},
	{
		save: 9,
		entries: 4,
		tasks: [
			{ id: 9, kind: "generation", state: "running", step: "tools" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
		],
	},
	{
		save: 10,
		entries: 4,
		tasks: [
			{ id: 9, kind: "generation", state: "terminal", step: "completed" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
			{ id: 14, kind: "generation", state: "pending", step: "prepare" },
		],
	},
	{
		save: 11,
		entries: 4,
		tasks: [
			{ id: 9, kind: "generation", state: "terminal", step: "completed" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
			{ id: 14, kind: "generation", state: "running", step: "prepare" },
		],
	},
	{
		save: 12,
		entries: 4,
		tasks: [
			{ id: 9, kind: "generation", state: "terminal", step: "completed" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
			{ id: 14, kind: "generation", state: "running", step: "request" },
		],
	},
	{
		save: 13,
		entries: 5,
		tasks: [
			{ id: 9, kind: "generation", state: "terminal", step: "completed" },
			{ id: 12, kind: "tool", state: "terminal", step: "completed" },
			{ id: 14, kind: "generation", state: "terminal", step: "completed" },
		],
	},
];

/** What the agent read, as a file in its folder. */
export const NOTES = [
	"# Tasks",
	"",
	"A task is saved before each of its steps.",
	"After a restart, a task that was running starts its step again.",
	"",
].join("\n");

const READ = [{ file: "tasks.md", lines: "3-4" }];

export const PARTS = [
	{
		part: "saves",
		title: "Each step is saved before the next one starts",
		recordings: ["saves"],
		sources: READ,
		html: `<p>You ask “Do the API tests pass?”. The agent runs them and answers. That takes 13 saves. Press one to see how far everything was.</p>
<style>.lane{display:grid;grid-template-columns:118px 1fr;gap:12px;align-items:center;padding:7px 0}.lane b{line-height:1.2;font-weight:600}.lane small{color:var(--ink-2)}.cells{display:grid;grid-template-columns:repeat(13,minmax(0,1fr));align-items:center;height:26px}.cells i{height:22px}.pending{border:2px solid var(--main);border-inline:0}.running{background:var(--main)}.waiting{background:color-mix(in oklab,var(--main) 38%,var(--canvas))}.end{width:4px;background:var(--ink)}.axis{border-top:1.5px solid var(--ink)}.axis .cells{height:44px}.axis button{height:44px;padding:0;border:0;background:none;color:inherit;font:600 14px var(--font);cursor:pointer}.axis button[aria-pressed=true]{background:var(--ink);color:var(--canvas)}#now{min-height:52px;margin-top:14px}</style>
<div class="picture" id="lanes" data-name="The 13 saves"></div>
<div class="key"><span><i class="pending" style="border-inline:2px solid var(--main)"></i>to do</span><span><i class="running"></i>running</span><span><i class="waiting"></i>waiting</span><span><i class="end" style="width:4px"></i>done</span></div>
<p id="now" data-name="How far it was" aria-live="polite"></p>
<script>(()=>{const saves=data.saves,names={9:"Answer you",12:"Run the tests",14:"Answer again"},lanes=document.getElementById("lanes"),now=document.getElementById("now");const cell=(i)=>document.createElement(i);
for(const id of [9,12,14]){const lane=cell("div");lane.className="lane";lane.dataset.name=names[id];lane.innerHTML="<div><b></b><small></small></div><div class='cells'></div>";lane.querySelector("b").textContent=names[id];lane.querySelector("small").textContent="task "+id;let before;for(const save of saves){const task=save.tasks.find((each)=>each.id===id),bar=cell("i");const state=task?.state==="terminal"?(before==="terminal"?"":"end"):task?.state;if(state)bar.className=state;before=task?.state;lane.lastChild.append(bar)}lanes.append(lane)}
const axis=cell("div");axis.className="lane axis";axis.innerHTML="<b>Save</b><div class='cells'></div>";const show=(at)=>{[...axis.lastChild.children].forEach((button,i)=>button.setAttribute("aria-pressed",i===at));const words={pending:"to do",running:"running",waiting:"waiting for another",terminal:"done"};now.textContent="Save "+(at+1)+": "+(saves[at].tasks.map((task)=>names[task.id]+" is "+words[task.state]).join(", ")||"your question is stored, and nothing is to do yet")+"."};saves.forEach((save,i)=>{const button=cell("button");button.textContent=save.save;button.dataset.name="Save "+save.save;button.onclick=()=>show(i);axis.lastChild.append(button)});lanes.append(axis);show(4)})()</script>`,
	},
	{
		part: "plug",
		title: "Pull the plug, and it goes on",
		sources: READ,
		html: `<p>The next process reads the same file and does what is still to do. What was finished never runs again.</p>
<div class="picture columns"><div class="box" data-name="After save 4"><b>After save 4</b><small class="quiet">The model was being asked. It is asked once more.</small></div><div class="box on" data-name="After save 7"><b>After save 7</b><small class="quiet">The tests were cut off. They run again only if that is safe; otherwise the model hears that they were interrupted.</small></div><div class="box" data-name="After save 13"><b>After save 13</b><small class="quiet">Nothing is left to do.</small></div></div>`,
	},
];

export const MORE = {
	part: "save-5",
	title: "What save 5 wrote",
	recordings: ["saves"],
	html: `<p>Three records in one save: all of them are written, or none. So the model can't have asked for the tests without somebody being told to run them.</p>
<div class="picture columns"><div class="box" data-name="Entry 3"><b>Entry 3, new</b><small class="quiet">What the model said: “I'll run the tests.”</small></div><div class="box" data-name="Task 12"><b>Task 12, new</b><small class="quiet">Run them.</small></div><div class="box" data-name="Task 9"><b>Task 9, changed</b><small class="quiet">Your question now waits for task 12.</small></div></div>`,
};
