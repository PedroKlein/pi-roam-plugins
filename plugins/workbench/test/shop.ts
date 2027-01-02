// A repo with one plugin, Deploys: its last commit has 0.4.0, and its folder 0.5.0. Unless it is `careful`, the new one
// stores more than before without saying so.
import { execFileSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DEPLOYS = fileURLToPath(new URL("deploys", import.meta.url));
const MODULES = fileURLToPath(new URL("../../../node_modules", import.meta.url));

const TSCONFIG = `{
	"extends": "@earendil-works/pi-roam/tsconfig.plugin.json",
	"include": ["*.ts", "*.tsx", "src/**/*"]
}
`;

const PACKAGE = `{
	"name": "deploys",
	"version": "0.5.0",
	"type": "module",
	"peerDependencies": { "@earendil-works/pi-roam": "^1.12.0" }
}
`;

const TEST = `import assert from "node:assert/strict";
import { it } from "node:test";
import { deploysPlugin } from "../plugin.ts";

it("has its name", () => {
	assert.equal(deploysPlugin.name, "example.deploys");
});
`;

export interface Shop {
	readonly root: string;
	readonly deploys: string;
	readonly commit: (message: string) => void;
	readonly remove: () => void;
}

interface ShopOptions {
	readonly careful?: boolean;
	/** Keeps the scene that Deploys has for the test Pi. */
	readonly scene?: boolean;
}

export function shop({ careful = false, scene = false }: ShopOptions = {}): Shop {
	const root = realpathSync(mkdtempSync(join(tmpdir(), "shop-")));
	const deploys = join(root, "plugins", "deploys");

	const git = (...args: readonly string[]): void => {
		execFileSync("git", ["-c", "user.name=Ana", "-c", "user.email=ana@example.com", ...args], { cwd: root });
	};

	const commit = (message: string): void => {
		git("add", "-A");
		git("-c", "commit.gpgsign=false", "commit", "-qm", message);
	};

	const write = (file: string, change: (text: string) => string): void => {
		writeFileSync(join(deploys, file), change(readFileSync(join(DEPLOYS, file), "utf8")));
	};

	git("init", "-qb", "main");
	symlinkSync(MODULES, join(root, "node_modules"));
	writeFileSync(join(root, ".gitignore"), "node_modules\n");
	writeFileSync(join(root, "package.json"), '{ "type": "module" }\n');
	writeFileSync(join(root, "README.md"), "# The shop's plugins\n\n- Deploys\n");
	writeFileSync(join(root, "GUIDE.md"), "# Guide\n");
	mkdirSync(join(root, ".roam"));
	writeFileSync(join(root, ".roam", "workbench.json"), '{ "mentions": ["README.md", "GUIDE.md"] }\n');
	cpSync(DEPLOYS, deploys, { recursive: true });
	writeFileSync(join(deploys, "package.json"), PACKAGE);
	writeFileSync(join(deploys, "CHANGELOG.md"), "# Changelog\n\n## [0.5.0]\n\n- Says who a deploy waits for.\n");
	writeFileSync(join(deploys, "README.md"), "# Deploys\n\n![The tab](images/pane.webp)\n");
	writeFileSync(join(deploys, "tsconfig.json"), TSCONFIG);
	mkdirSync(join(deploys, "images"));
	writeFileSync(join(deploys, "images", "pane.webp"), "");

	if (!scene) {
		rmSync(join(deploys, "test", "scene.ts"));
	}

	writeFileSync(join(deploys, "test", "deploys.test.ts"), TEST);
	write("plugin.json", (text) => text.replace("0.5.0", "0.4.0"));

	if (!careful) {
		write("contract.ts", (text) => text.replace(", waitsFor: opt(str()) }", " }"));
	}

	write("messages.ts", (text) => text.replace('live: "Live"', 'live: "Runs"'));

	write("server.ts", (text) =>
		text
			.replace(', waitsFor: "Ana"', "")
			.replace("async ({ app, waitsFor }", "async ({ app }")
			.replace("{ app, waitsFor }", "{ app }"),
	);

	commit("feat: deploys");

	for (const file of ["plugin.json", "contract.ts", "server.ts", "messages.ts"]) {
		write(file, (text) => text);
	}

	return {
		root,
		deploys,
		commit,
		remove: () => {
			rmSync(root, { recursive: true });
		},
	};
}
