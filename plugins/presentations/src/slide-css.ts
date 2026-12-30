// What every slide starts from, over its deck's look: sizes for a room instead of a desk, and a few ways to lay a slide
// out. The look's tokens give the colours and fonts, and each has a value of its own for a deck without a look.

export const SLIDE_CSS = `
:root{--text:26px;--text-s:20px;--text-xs:17px;--text-l:34px;--title:54px;--display:92px;--control:60px;--bar:88}
html,body{width:1280px;height:720px;min-height:0;margin:0;overflow:hidden}
body{position:relative;background:var(--canvas,#fff);color:var(--ink,#17191c);font:400 26px/1.4 var(--font,system-ui,sans-serif)}
.slide,.slide *{box-sizing:border-box}
.slide :is(h1,h2,h3,p,ul,ol,figure){margin:0;padding:0}
.slide{position:absolute;inset:0;display:flex;flex-direction:column;gap:36px;padding:62px 72px 84px;background:var(--canvas,#fff);color:var(--ink,#17191c)}
.slide.tint{background:var(--main-soft,#e9eef7)}
.slide.main{background:var(--main,#1f3a5f);color:var(--on-main,#fff)}
.slide.deep{background:color-mix(in oklab,var(--main,#1f3a5f) 45%,#0b0d10);color:#fff}
.slide.ends{justify-content:space-between}
.slide.middle{justify-content:center}
.slide h1{max-width:21em;font:700 54px/1.08 var(--font-display,var(--font,system-ui));letter-spacing:-.02em;text-wrap:balance}
.slide h1.huge{font-size:92px;line-height:1}
.slide h2{font:600 32px/1.2 var(--font-display,var(--font,system-ui));letter-spacing:-.01em}
.slide .quiet{color:color-mix(in oklab,currentColor 74%,transparent)}
.slide .large{font-size:32px;line-height:1.35}
.slide .hot{color:var(--main-text,var(--main,#1f3a5f))}
.slide .number{display:block;font:700 76px/1 var(--font-display,var(--font,system-ui));letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.slide .number.huge{font-size:148px}
.slide .fill{flex:1;min-height:0}
.slide .columns{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:56px}
.slide .columns.wide-left{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)}
.slide .columns.wide-right{grid-template-columns:minmax(0,1fr) minmax(0,1.5fr)}
.slide .below>*+*{margin-top:12px}
.slide .topped>*{border-top:3px solid currentColor;padding-top:18px}
.slide .source{position:absolute;bottom:32px;left:72px;max-width:900px;font-size:17px;line-height:1.3;color:color-mix(in oklab,currentColor 72%,transparent)}
.slide .chart{height:100%;min-height:200px;font-size:18px}
.slide .moments{position:relative;display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:36px;font-size:29px}
.slide .moments h2{font-size:36px}
.slide .moments>*{position:relative;padding-top:58px}
.slide .moments>*::before{position:absolute;top:0;left:0;width:26px;height:26px;border-radius:50%;background:var(--main,#1f3a5f);content:""}
.slide .moments>*:not(:last-child)::after{position:absolute;top:12px;right:-24px;left:38px;border-top:3px dashed var(--line-2,#ccd2da);content:""}
.slide table.sides{width:100%;border-collapse:collapse;font-size:27px;line-height:1.25}
.slide table.sides :is(th,td){height:auto;padding:19px 24px;border:0;border-top:2px solid var(--line-2,#ccd2da);background:none;color:inherit;font-size:inherit;text-align:left;vertical-align:baseline}
.slide table.sides tr:first-child :is(th,td){border:0;font-size:23px;font-weight:600}
.slide table.sides :is(th,td):first-child{padding-left:0;font-weight:600}
.slide table.sides .ours{background:var(--main-soft,#e9eef7);font-weight:600}
`;

/** A slide's HTML with what every slide starts from. */
export const asSlide = (html: string): string => `<style>${SLIDE_CSS}</style>${html}`;
