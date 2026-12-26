// The plugin on the server: everyone's todo list, which outlives the sessions its items came from.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveTodos } from "./src/todos.ts";

export default defineFacet((host) => {
	serveTodos(host);
});
