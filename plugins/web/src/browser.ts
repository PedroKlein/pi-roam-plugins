// What Web asks of the Browser plugin: to open a page for a person. Roam only connects an exact copy of that plugin's own
// declaration.
import { method, nul, obj, plugin, Server, SessionId, str } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";

export const PageOpener = plugin("pedroklein.browser").remote("page-opener", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: { open: method(obj({ url: str({ min: 1, max: 8000 }) }), nul()) },
});
