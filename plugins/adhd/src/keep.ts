// Writing anything down: it is kept first, as not sorted, and then the model of the session on the page finds its place.
import { BACKGROUND_CONTEXT, type Context, type SessionId, until, uuidv7 } from "@earendil-works/pi-roam/v1";
import { plugin, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { Desk } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";
import { askHelper } from "./ask-helper.ts";
import { today } from "./days.ts";
import { useDesk } from "./desk-here.ts";
import { useSessionHere } from "./session-here.ts";

type Fresh = Readonly<{
	id: string;
	isSorting: boolean;
	/** Whether to say where it went: on the Desk a person sees it. */
	isTold: boolean;
}>;

const LastKept = plugin(adhdPlugin.name).pageSlot<Fresh | undefined>("fresh", { initial: undefined });

/** What was written down last. */
export function useFresh(): Fresh | undefined {
	return usePageSlot(LastKept)[0];
}

/** Keeps a text; `undefined` until it can. */
export function useKeep(isTold: boolean): ((text: string, context: Context) => Promise<void>) | undefined {
	const desk = useDesk();
	const from = useSessionHere();
	const host = useHost();
	const [, setFresh] = usePageSlot(LastKept);

	if (desk === undefined) {
		return undefined;
	}

	const sort = async (id: string, text: string, session: SessionId) => {
		const sorted = await askHelper(host, session, async (helper, ctx) => helper.sort({ text, today: today() }, ctx));

		await host.root(async (ctx) => {
			const { kept, move } = await ctx.get(Desk, {});
			const now = (await until(kept, () => true, ctx)).find((each) => each.id === id);

			if (sorted !== undefined && now?.drawer === "unsorted") {
				await move({ id, ...sorted }, ctx);
			}
		}, BACKGROUND_CONTEXT);
	};

	return async (text, context) => {
		const id = uuidv7();
		setFresh({ id, isSorting: from !== undefined, isTold });
		await desk.send.keep({ id, drawer: "unsorted", parts: [text], from: from ?? null }, context);

		if (from !== undefined) {
			const sorted = () => {
				setFresh((now) => (now?.id === id ? { ...now, isSorting: false } : now));
			};

			sort(id, text, from.session).then(sorted, sorted);
		}
	};
}
