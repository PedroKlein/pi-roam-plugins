import { defineFacet } from "@earendil-works/pi-roam/v1";
import { openAICompletionsApi } from "@earendil-works/pi-roam/v1/worker";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { ModelProviderCode } from "@earendil-works/pi-roam/v1/worker/providers";
import { BackendKind } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, BackendKind);

	self.contribute(ModelProviderCode, [
		{
			kind: BackendKind.name,
			load: async () =>
				Promise.resolve({
					...openAICompletionsApi(),
					id: "test-backend",
					name: "Test backend",
					auth: { apiKey: { name: "Key", resolve: async () => Promise.resolve(undefined) } },
					getModels: () => [],
				}),
		},
	]);
});
