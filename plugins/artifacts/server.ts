// The plugin on the server: what is said about artifacts, who is here, how they look, and the empty frame a piece is
// drawn in.
import { gzipSync } from "node:zlib";
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { Http, serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { Asked, FRAME, KIT } from "./contract.ts";
import { artifactsPlugin } from "./share/plugin.ts";
import { FRAME_HEADERS, FRAME_PAGE } from "./src/frame-page.ts";
import { serveKeeping } from "./src/keeping.ts";
import { KIT_FILES } from "./src/kit.ts";
import { serveLooks } from "./src/looks.ts";
import { serveStyles } from "./src/style-store.ts";
import { serveTalk } from "./src/talk.ts";
import { serveTalkStore } from "./src/talk-store.ts";

/** Every page that shows an artifact loads it: 700 kB, mostly fonts. */
const kit = gzipSync(JSON.stringify(KIT_FILES));

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [Asked]);
	serveTalkStore(host);
	serveTalk(host);
	serveStyles(host);
	serveLooks(host);
	serveKeeping(host);

	contribute(host, artifactsPlugin.id("frames"), (self) => {
		self.contribute(Http, {
			csp: { "frame-src": ["'self'"] },
			routes: {
				[`GET ${FRAME}`]: {
					public: true,
					handler: async () => Promise.resolve({ kind: "html", body: FRAME_PAGE, headers: FRAME_HEADERS }),
				},
				[`GET ${KIT}`]: {
					public: true,
					handler: async () =>
						Promise.resolve({
							kind: "bytes",
							mime: "application/json",
							size: kit.length,
							inline: true,
							read: async (offset, length) => Promise.resolve(kit.subarray(offset, offset + length)),
							headers: { "Content-Encoding": "gzip", "Cache-Control": "public, max-age=86400" },
						}),
				},
			},
		});
	});
});
