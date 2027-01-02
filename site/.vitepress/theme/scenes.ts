import type { Scene } from "./player.ts";

const modules = import.meta.glob<{ readonly scene: Scene }>("./scenes/*.ts");

export async function loadScene(plugin: string): Promise<Scene> {
	const load = modules[`./scenes/${plugin}.ts`];
	if (load === undefined) {
		throw new Error(`${plugin} has no scene in theme/scenes`);
	}
	return (await load()).scene;
}
