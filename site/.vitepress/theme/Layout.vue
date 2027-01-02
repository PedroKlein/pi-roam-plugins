<script setup lang="ts">
import DefaultTheme from "vitepress/theme";
import PluginFriends from "./PluginFriends.vue";
import PluginTop from "./PluginTop.vue";

const { Layout } = DefaultTheme;
</script>

<template>
	<Layout>
		<template #doc-before><PluginTop /></template>
		<template #doc-footer-before><PluginFriends /></template>
	</Layout>
</template>
