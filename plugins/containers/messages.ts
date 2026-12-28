// Every text a person reads.
import { containersPlugin } from "./plugin.ts";

export const messages = containersPlugin.messages({
	en: {
		tickRead: "Read",
		tickEdit: "Change",
		tickWork: "Do its work",
		tickReach: "Work inside",
		containers: "Fresh containers",
		container: "Container",
		image: "Image",
		imageHint: "It needs a shell, and git for routines that work in a repository. node:24 has both.",
		needsImage: "Say which image.",
		engine: "Runs on",
		docker: "Docker",
		dockerHint: "The one the docker command on this device talks to.",
		kubernetes: "Kubernetes",
		kubernetesHint: "A pod for each run. Your current context is never used, so name one.",
		context: "Context",
		namespace: "Namespace",
		needsContext: "Say which context and namespace.",
		about: "Each run of a routine that uses it gets a new container, removed when the run ends.",
		save: "Save",
	},
});
