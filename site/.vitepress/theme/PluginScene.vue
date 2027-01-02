<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { type Playing, play, type Scene } from "./player.ts";
import { loadScene } from "./scenes.ts";

const { plugin, hasSteps = false } = defineProps<{ plugin: string; hasSteps?: boolean }>();

const host = ref<HTMLElement>();
const scene = shallowRef<Scene>();
const beat = ref(0);
const isPaused = ref(false);
const isStill = ref(false);
let playing: Playing | undefined;
let isSeen = false;
let hasStoppedItself = false;
let seen: IntersectionObserver | undefined;

async function show(): Promise<void> {
	const wanted = plugin;
	const next = await loadScene(wanted);
	if (!host.value || wanted !== plugin) {
		return;
	}
	playing?.stop();
	scene.value = next;
	isPaused.value = false;
	hasStoppedItself = false;
	beat.value = isStill.value ? next.still : 0;
	playing = play(host.value, next, isStill.value, {
		onBeat: (now) => {
			beat.value = now;
		},
		onPause: (now) => {
			isPaused.value = now;
		},
	});
	rest();
}

/** Stops out of sight, and goes on once it is back unless the person paused it. */
function rest(): void {
	if (isSeen === isPaused.value && (!isSeen || hasStoppedItself)) {
		hasStoppedItself = !isSeen;
		playing?.toggle();
	}
}

function toggle(): void {
	hasStoppedItself = false;
	playing?.toggle();
}

onMounted(() => {
	isStill.value = matchMedia("(prefers-reduced-motion: reduce)").matches;
	seen = new IntersectionObserver(([entry]) => {
		isSeen = entry?.isIntersecting ?? false;
		rest();
	});
	if (host.value) {
		seen.observe(host.value);
	}
	void show();
});

watch(() => plugin, show);

onBeforeUnmount(() => {
	playing?.stop();
	seen?.disconnect();
});
</script>

<template>
	<div class="player">
		<div ref="host" class="host" :class="`scene-${plugin}`" role="img" :aria-label="scene?.beats.map(({ say }) => say).join(' ')"></div>
		<div class="say">
			<button v-if="!isStill" type="button" :aria-label="isPaused ? 'Play' : 'Pause'" @click="toggle">
				<svg viewBox="0 0 16 16" aria-hidden="true"><path :d="isPaused ? 'M3 1l11 7-11 7z' : 'M2 1h4v14H2zM10 1h4v14h-4z'" /></svg>
			</button>
			<span>{{ scene?.beats[beat]?.say }}</span>
		</div>
		<div v-if="hasSteps && !isStill" class="beats">
			<button v-for="(each, index) in scene?.beats" :key="index" type="button" :aria-label="`Step ${index + 1}: ${each.say}`" :aria-current="index === beat" @click="playing?.goTo(index)"></button>
		</div>
	</div>
</template>
