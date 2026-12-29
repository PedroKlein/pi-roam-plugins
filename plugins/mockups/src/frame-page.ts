// The empty page a screen is drawn in: a frame with an origin of its own, which reaches nothing of Pi's. The canvas
// hands it the screen's HTML, so it holds nothing by itself.
import { drawCharts } from "./chart-script.ts";
import { frameScript } from "./frame-script.ts";

const POLICY = [
	"default-src 'none'",
	"script-src 'unsafe-inline' https:",
	"style-src 'unsafe-inline' https:",
	"img-src data: blob: https:",
	"font-src data: https:",
	"media-src data: https:",
	"form-action 'none'",
	"base-uri 'none'",
	"frame-ancestors 'self'",
	"sandbox allow-scripts",
].join("; ");

export const FRAME_HEADERS = { "Content-Security-Policy": POLICY, "X-Frame-Options": "SAMEORIGIN" };

export const FRAME_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><script>window.drawCharts=${drawCharts.toString()};(${frameScript.toString()})()</script></head><body></body></html>`;
