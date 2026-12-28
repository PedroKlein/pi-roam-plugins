// Guide's tile on Home.
import { homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";

/** An open book. */
const BOOK: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 0, "blue"],
		[0, 1, "blue"],
		[0, 3, "coral"],
		[0, 4, "coral"],
		[1, 0, "blue"],
		[1, 2, "blue"],
		[1, 4, "coral"],
		[2, 0, "blue"],
		[2, 2, "blue"],
		[2, 4, "coral"],
		[3, 0, "blue"],
		[3, 1, "blue"],
		[3, 2, "blue"],
		[3, 3, "coral"],
		[3, 4, "coral"],
		[4, 2, "coral"],
	],
};

export function GuideTile({ onTile }: HomeTileProps): null {
	const { t } = useMessages(messages);

	useLayoutEffect(() => {
		onTile({ title: t("guide"), glyph: BOOK, path: homePath([], GuideApp) });
	}, [onTile, t]);

	return null;
}
