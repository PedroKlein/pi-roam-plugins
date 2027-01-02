<script setup lang="ts">
import { withBase } from "vitepress";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { GROUPS, PLUGINS } from "../plugins.ts";
import { DAY } from "./day.ts";
import PluginScene from "./PluginScene.vue";
import { showPet } from "./parts.ts";

const MORNING = "#f8cf7c";
const nameOf = (id: string): string => PLUGINS.find((plugin) => plugin.id === id)?.name ?? id;

const at = ref(-1);
const shown = ref(PLUGINS[0]?.id ?? "");
const cat = ref<HTMLElement>();
const steps = ref<HTMLElement>();
const now = computed(() => DAY[at.value]);
let seen: IntersectionObserver | undefined;
let arrival: ReturnType<typeof setTimeout> | undefined;

function settle(mood: "calm" | "walk" | "sleep"): void {
	if (cat.value !== undefined) {
		showPet(cat.value, "Pip", mood, 2);
	}
}

function goTo(step: number): void {
	const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
	steps.value
		?.querySelector(`[data-hour="${step}"]`)
		?.scrollIntoView({ block: "center", behavior: isStill ? "auto" : "smooth" });
}

watch(at, () => {
	settle("walk");
	clearTimeout(arrival);
	arrival = setTimeout(() => {
		settle(at.value === DAY.length - 1 ? "sleep" : "calm");
	}, 900);
});

onMounted(() => {
	settle("calm");
	const isPhone = innerWidth <= 960;
	seen = new IntersectionObserver(
		(entries) => {
			for (const { isIntersecting, target } of entries) {
				if (isIntersecting) {
					at.value = Number((target as HTMLElement).dataset["hour"]);
				}
			}
		},
		{ rootMargin: isPhone ? "-74% 0px -25% 0px" : "-50% 0px -49% 0px" },
	);
	for (const step of steps.value?.querySelectorAll("[data-hour]") ?? []) {
		seen.observe(step);
	}
});

onBeforeUnmount(() => {
	seen?.disconnect();
	clearTimeout(arrival);
});
</script>

<template>
	<div class="home" :style="{ '--sky': now?.sky ?? MORNING }">
		<div class="sky">
			<div ref="steps" class="day">
				<div class="window">
					<div class="walk" :style="{ '--along': at < 0 ? 0 : at / (DAY.length - 1) }"><div v-show="at >= 0" ref="cat"></div></div>
					<PluginScene :plugin="now?.plugin ?? 'pets'" />
					<nav class="hours" aria-label="The day">
						<button v-for="({ time, plugin }, index) in DAY" :key="plugin" type="button" :aria-label="`${time}, ${nameOf(plugin)}`" :aria-current="index === at" @click="goTo(index)"></button>
					</nav>
				</div>
				<section data-hour="-1" class="step hero">
					<h1>Your agents work all day. You don’t have to watch.</h1>
					<p>{{ PLUGINS.length }} plugins for <a href="https://pi.dev">Pi Roam</a>. Agents ask you properly, wait before they break something, and come and find you when they need you.</p>
					<p class="go"><a :href="withBase('/guide')">Start with Guide</a><a href="#all">See all {{ PLUGINS.length }}</a></p>
				</section>
				<section v-for="({ time, plugin, title, text }, index) in DAY" :key="plugin" :data-hour="index" class="step">
					<time>{{ time }}</time>
					<h2>{{ title }}</h2>
					<p>{{ text }}</p>
					<a :href="withBase(`/${plugin}`)">{{ nameOf(plugin) }}</a>
				</section>
			</div>
		</div>
		<section id="all" class="all">
			<h2>All {{ PLUGINS.length }}, and each works without the others</h2>
			<p>Only Mockups, Presentations and Explainers need one more, Artifacts.</p>
			<div class="shelf">
				<div>
					<template v-for="{ name, plugins } in GROUPS" :key="name">
						<h3>{{ name }}</h3>
						<ul>
							<li v-for="each in plugins" :key="each.id">
								<a :href="withBase(`/${each.id}`)" :class="{ on: shown === each.id }" @mouseenter="shown = each.id" @focus="shown = each.id"><b>{{ each.name }}</b><span>{{ each.promise }}</span></a>
							</li>
						</ul>
					</template>
				</div>
				<div class="preview"><PluginScene :plugin="shown" /></div>
			</div>
		</section>
		<section class="install">
			<div>
				<h2>Start with Guide</h2>
				<p>It lets you try seven plugins in a practice session with a made-up project, which costs nothing. Then it adds the ones you want with a button each.</p>
				<p>A plugin runs with Pi’s own rights on your machine, so read what you install.</p>
			</div>
			<div>
				<pre><code>git clone https://github.com/PedroKlein/pi-roam-plugins
pi-roam plugin install pi-roam-plugins/plugins/guide</code></pre>
				<a :href="withBase('/install')">Other ways to install</a>
			</div>
		</section>
	</div>
</template>
