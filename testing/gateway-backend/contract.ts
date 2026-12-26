// A model provider kind over an address a test serves, so the gateway's tests meet real HTTP answers.
import { arr, editor, obj, plugin, str } from "@earendil-works/pi-roam/v1";
import { ModelId, ModelProvider } from "@earendil-works/pi-roam/v1/providers";

export const backendPlugin = plugin("pedroklein.test-backend");

export const Backend = obj({ baseUrl: str(), key: str(), models: arr(ModelId) });

export const BackendKind = backendPlugin.thing("backend", {
	implements: ModelProvider,
	version: 1,
	make: { atLeast: editor, for: "people" },
	ticks: {},
	input: Backend,
});
