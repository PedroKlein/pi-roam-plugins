<script setup lang="ts">
import { useData, withBase } from "vitepress";
import { computed } from "vue";
import { GROUPS } from "../plugins.ts";
import PluginScene from "./PluginScene.vue";

const { page } = useData();
const group = computed(() =>
	GROUPS.find(({ plugins }) => plugins.some(({ id }) => page.value.relativePath === `${id}.md`)),
);
const plugin = computed(() => group.value?.plugins.find(({ id }) => page.value.relativePath === `${id}.md`));
</script>

<template>
	<section v-if="plugin" class="plugin-top" :style="{ '--ground': group?.ground }">
		<h1>{{ plugin.name }}</h1>
		<p class="promise">{{ plugin.promise }}</p>
		<PluginScene :plugin="plugin.id" has-steps />
		<blockquote>“{{ plugin.problem }}”</blockquote>
		<a class="add" :href="withBase('/install#install-a-plugin')">Install</a>
	</section>
</template>
