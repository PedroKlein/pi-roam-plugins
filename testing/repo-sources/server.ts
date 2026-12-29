import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { RepoSources } from "../../plugins/places/contract.server.ts";
import { repoSourcesPlugin } from "./plugin.ts";

const REPOS = [
	{ identity: "github.com/northwind/payments-api", description: "Charges and refunds" },
	{ identity: "github.com/northwind/payments-web", description: "The payment form" },
	{ identity: "github.com/northwind/storefront", description: "The shop" },
];

export default defineFacet((host) => {
	contribute(host, repoSourcesPlugin.id("github"), (self) => {
		self.contribute(RepoSources, {
			name: "Northwind GitHub",
			find: async (query) => Promise.resolve(REPOS.filter(({ identity }) => identity.includes(query))),
		});
	});

	contribute(host, repoSourcesPlugin.id("gitlab"), (self) => {
		self.contribute(RepoSources, {
			name: "Northwind GitLab",
			find: async (query) =>
				query === "payments" ? Promise.reject(new Error("the server doesn't answer")) : Promise.resolve([]),
		});
	});
});
