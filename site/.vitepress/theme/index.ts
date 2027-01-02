import "@fontsource-variable/atkinson-hyperlegible-mono";
import "@fontsource-variable/atkinson-hyperlegible-next";
import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import HomeDay from "./HomeDay.vue";
import Layout from "./Layout.vue";
import "./scene.css";
import "./style.css";

export default {
	extends: DefaultTheme,
	Layout,
	enhanceApp: ({ app }) => {
		app.component("HomeDay", HomeDay);
	},
} satisfies Theme;
