<script setup lang="ts">
import { useData, withBase } from "vitepress";
import { computed } from "vue";
import { PLUGINS } from "../plugins.ts";

const { page } = useData();
const friends = computed(() =>
	Object.entries(PLUGINS.find(({ id }) => page.value.relativePath === `${id}.md`)?.friends ?? {}),
);
const nameOf = (id: string): string => PLUGINS.find((plugin) => plugin.id === id)?.name ?? id;
</script>

<template>
	<section v-if="friends.length > 0" class="friends">
		<h2>Goes well with</h2>
		<ul>
			<li v-for="[id, how] in friends" :key="id"><a :href="withBase(`/${id}`)">{{ nameOf(id) }}</a>{{ how }}</li>
		</ul>
	</section>
</template>
