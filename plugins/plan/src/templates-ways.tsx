// The ways to the templates from a session's message box: `/`, which writes the request there, and the command menu.
import type { FacetSelf, SessionId } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { type Command, command, useCommand, useHeld } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import {
	type ComposerButtonProps,
	composerPart,
	type TextSourceProps,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { type Template, Templates } from "../contract.ts";
import { messages } from "../messages.ts";
import { planPlugin } from "../plugin.ts";
import { PlanIcon } from "./icons.tsx";
import { SHIPPED } from "./shipped.ts";
import { TemplatesPage } from "./templates-page.tsx";
import { sessionRoute, TemplatesRoute } from "./templates-route.ts";
import { useWords } from "./words.ts";

const OpenTemplates: Command = {
	id: planPlugin.id("templates"),
	title: messages.message("planTemplates"),
	icon: PlanIcon,
};

export function templatesOverPage(self: FacetSelf): void {
	modalRouteView(self, { id: TemplatesRoute, component: TemplatesPage, route: sessionRoute });
	command(self, OpenTemplates);
	composerPart(self, { slot: "below", part: planPlugin.id("templates"), component: TemplatesCommand });

	composerPart(self, {
		slot: "suggestions",
		part: planPlugin.id("templates-list"),
		trigger: { character: "/", position: "start" },
		completes: { kind: "text", title: messages.message("planTemplates"), source: TemplateSource },
	});
}

function TemplatesCommand({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <Opens session={session} />;
}

function Opens({ session }: { readonly session: SessionId }): null {
	useCommand(OpenTemplates, () => {
		openModalRoute(TemplatesRoute, [session]);
	});

	return null;
}

function TemplateSource({ query, where: { session }, report }: TextSourceProps): ReactNode {
	const t = useWords();
	const hold = useHeld(Templates, {}, ["kept"]);
	const kept = hold.kind === "ready" ? hold.held.data.kept : undefined;
	const done = hold.kind !== "loading";

	useEffect(() => {
		const all = [...SHIPPED, ...(kept ?? [])];

		const items = all.map(({ id, template: { title, about } }) => ({
			key: id,
			label: slugOf(title),
			hint: about,
			score: rankLabel(query, slugOf(title)),
			insert: t("followStart", title),
		}));

		report({ query, items: session === undefined ? [] : items.filter(({ score }) => score > 0), done });
	}, [query, report, session, kept, done, t]);

	return null;
}

function slugOf(title: Template["title"]): string {
	return title
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "");
}
