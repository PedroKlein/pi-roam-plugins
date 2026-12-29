// The parts every starter shares, as plain CSS classes. Their colours, sizes, corners and fonts are the starter's
// tokens, so changing a token changes every screen.

export const KIT_CSS = `
*,*::before,*::after{box-sizing:border-box}
body{background:var(--canvas);color:var(--ink);font:400 var(--text)/1.5 var(--font);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;font-feature-settings:"cv11","ss03"}
h1,h2,h3,h4,p,ul,ol,dl,dd,figure,fieldset{margin:0;padding:0;border:0}
ul,ol{list-style:none}
h1,h2,h3,h4{font-weight:600;line-height:1.25;letter-spacing:-.011em;text-wrap:balance}
h1{font-size:var(--title);letter-spacing:-.02em}
h2{font-size:var(--text-l)}
h3,h4{font-size:var(--text)}
p{text-wrap:pretty}
a{color:inherit;text-decoration:none}
a.link{color:var(--main-text);font-weight:500}
a.link:hover{text-decoration:underline}
img,svg{display:block;max-width:100%}
button,input,select,textarea{font:inherit;color:inherit;letter-spacing:inherit}
small,.small{font-size:var(--text-s)}
.muted{color:var(--ink-2)}
.faint{color:var(--ink-3)}
.num{font-variant-numeric:tabular-nums}
.mono{font-family:var(--font-mono);font-size:.94em}
.strong{font-weight:600}
.cut{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
[data-icon]{display:inline-block;flex:none;width:1.25em;height:1.25em;vertical-align:-.25em;background:currentColor;-webkit-mask:var(--icon) center/contain no-repeat;mask:var(--icon) center/contain no-repeat}

.row{display:flex;align-items:center;gap:var(--s2)}
.stack{display:flex;flex-direction:column;gap:var(--s2)}
.gap-1{gap:var(--s1)}.gap-3{gap:var(--s3)}.gap-4{gap:var(--s4)}.gap-6{gap:var(--s6)}
.spacer{flex:1}
.grid{display:grid;gap:var(--s4)}
.cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}
.cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}
.split{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:var(--s6);align-items:start}
.line{height:1px;background:var(--line)}

.app{display:grid;grid-template-columns:240px minmax(0,1fr);height:100vh;overflow:hidden}
.app.with-details{grid-template-columns:220px minmax(0,1fr) 380px}
.app.no-side{grid-template-columns:minmax(0,1fr) 420px}
.details{display:flex;min-width:0;min-height:0;flex-direction:column;overflow:auto;border-left:1px solid var(--line);background:var(--surface)}
.details>.panel-body{display:flex;flex:1 0 auto;flex-direction:column;gap:var(--s4)}
.details>footer{display:flex;flex-direction:column;gap:var(--s3);padding:var(--s4);border-top:1px solid var(--line)}
.side{display:flex;flex-direction:column;gap:var(--s4);padding:var(--s3);border-right:1px solid var(--line);background:var(--sunken)}
.brand{display:flex;align-items:center;gap:10px;height:36px;padding:0 var(--s2);font-weight:600}
.logo{display:grid;flex:none;width:26px;height:26px;place-items:center;border-radius:7px;background:var(--main);color:var(--on-main);font-size:13px;font-weight:700}
.nav{display:flex;flex-direction:column;gap:1px}
.nav-title{padding:var(--s2) 10px 4px;color:var(--ink-3);font-size:var(--text-xs);font-weight:500}
.nav a{display:flex;align-items:center;gap:10px;min-height:var(--nav-row,32px);padding:0 10px;border-radius:var(--corner-s);color:var(--ink-2);font-weight:500}
.nav a [data-icon]{width:17px;height:17px;color:var(--ink-3)}
.nav a:hover{background:var(--hover)}
.nav a[aria-current]{background:var(--selected);color:var(--ink)}
.nav a[aria-current] [data-icon]{color:var(--main-text)}
.nav .count{margin-left:auto;color:var(--ink-3);font-size:var(--text-xs);font-variant-numeric:tabular-nums}
.nav [aria-current] .count{color:var(--ink-2)}
.side-foot{margin-top:auto}
.main-col{display:flex;min-width:0;min-height:0;flex-direction:column}
.top{display:flex;flex:none;align-items:center;gap:var(--s3);height:56px;padding:0 var(--s6);border-bottom:1px solid var(--line);background:var(--surface)}
.crumbs{display:flex;align-items:center;gap:6px;color:var(--ink-3)}
.crumbs [aria-current]{color:var(--ink);font-weight:500}
.crumbs [data-icon]{width:14px;height:14px}
.body{display:flex;flex:1;min-height:0;flex-direction:column;gap:var(--s6);padding:var(--s6);overflow:auto}
.page-head{display:flex;align-items:flex-start;gap:var(--s4)}
.page-head>:first-child{flex:1;min-width:0}
.page-head p{margin-top:4px;color:var(--ink-2)}

.panel{min-width:0;border:1px solid var(--line);border-radius:var(--corner);background:var(--surface);box-shadow:var(--shadow-1)}
.panel-head{display:flex;align-items:center;gap:var(--s2);min-height:52px;padding:0 var(--s4);border-bottom:1px solid var(--line)}
.panel-head h2,.panel-head h3{font-size:var(--text)}
.panel-body{padding:var(--s4)}
.panel-foot{display:flex;align-items:center;gap:var(--s2);padding:var(--s3) var(--s4);border-top:1px solid var(--line);color:var(--ink-2);font-size:var(--text-s)}

.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:var(--control);padding:0 14px;border:1px solid var(--line-2);border-radius:var(--corner-s);background:var(--surface);box-shadow:var(--shadow-1);color:var(--ink);font-weight:500;white-space:nowrap;cursor:pointer}
.btn:hover{background:var(--hover-solid)}
.btn [data-icon]{width:16px;height:16px;margin-left:-2px}
.btn.main{border-color:transparent;background:var(--main);color:var(--on-main);box-shadow:none}
.btn.main:hover{background:var(--main-strong)}
.btn.quiet{border-color:transparent;background:none;box-shadow:none;color:var(--ink-2)}
.btn.quiet:hover{background:var(--hover)}
.btn.bad{border-color:transparent;background:var(--bad);color:#fff;box-shadow:none}
.btn.small{height:calc(var(--control) - 8px);padding:0 10px;font-size:var(--text-s)}
.btn.wide{display:flex;width:100%}
.btn.icon{width:var(--control);padding:0}
.btn.icon.small{width:calc(var(--control) - 8px)}
.btn.icon [data-icon]{margin:0}
.btn:disabled,.btn[aria-disabled=true]{background:var(--sunken);border-color:var(--line);color:var(--ink-3);box-shadow:none;cursor:default}
:is(.btn,a,input,select,textarea):focus-visible,.is-focus{outline:2px solid var(--main);outline-offset:2px}

.field{display:flex;flex-direction:column;gap:6px;min-width:0}
.field>span:first-child,.label{font-weight:500}
.field .hint{color:var(--ink-2);font-size:var(--text-s)}
.field .error{display:flex;align-items:center;gap:5px;color:var(--bad-text);font-size:var(--text-s)}
input:not([type=checkbox],[type=radio],[type=range]),select,textarea,.input{width:100%;height:var(--control);padding:0 11px;border:1px solid var(--line-2);border-radius:var(--corner-s);background-color:var(--surface);box-shadow:var(--shadow-1)}
textarea{height:auto;padding:8px 11px;resize:none}
.input{display:flex;align-items:center;gap:8px}
.input input{height:auto;padding:0;border:0;outline:0;background:none;box-shadow:none}
.input [data-icon]{width:16px;height:16px;color:var(--ink-3)}
.input:focus-within{border-color:var(--main);box-shadow:0 0 0 3px var(--main-soft)}
select{appearance:none;padding-right:32px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23888' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4.5 6.5 3.5 3.5 3.5-3.5'/%3E%3C/svg%3E");background-position:right 9px center;background-repeat:no-repeat}
::placeholder{color:var(--ink-3);opacity:1}
[aria-invalid=true]{border-color:var(--bad)!important}
.check{display:flex;align-items:flex-start;gap:10px}
input[type=checkbox],input[type=radio]{appearance:none;display:grid;flex:none;width:18px;height:18px;margin:1px 0 0;place-items:center;border:1px solid var(--line-3);border-radius:5px;background:var(--surface)}
input[type=radio]{border-radius:50%}
input[type=checkbox]:checked{border-color:var(--main);background:var(--main) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m3.8 8.4 2.8 2.8 5.6-6'/%3E%3C/svg%3E") center/100%}
input[type=radio]:checked{border:5.5px solid var(--main);background:#fff}
input[type=checkbox].switch{width:36px;height:21px;margin:0;border:0;border-radius:99px;background:var(--line-3);transition:background .15s}
input[type=checkbox].switch::after{content:"";width:17px;height:17px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0/.25);transform:translateX(-7.5px);transition:transform .15s}
input[type=checkbox].switch:checked{background:var(--main)}
input[type=checkbox].switch:checked::after{transform:translateX(7.5px)}
.choice{display:flex;align-items:flex-start;gap:12px;padding:var(--s3) var(--s4);border:1px solid var(--line-2);border-radius:var(--corner);background:var(--surface)}
.choice:has(:checked){border-color:var(--main);box-shadow:inset 0 0 0 1px var(--main)}
.segment{display:inline-flex;padding:3px;border-radius:calc(var(--corner-s) + 2px);background:var(--sunken-2)}
.segment>*{display:flex;align-items:center;gap:6px;height:calc(var(--control) - 8px);padding:0 12px;border:0;border-radius:var(--corner-s);background:none;color:var(--ink-2);font-size:var(--text-s);font-weight:500}
.segment>[aria-pressed=true]{background:var(--raised);color:var(--ink);box-shadow:var(--shadow-1),0 0 0 .5px var(--line-2)}
.tabs{display:flex;gap:var(--s5);border-bottom:1px solid var(--line)}
.tabs a{display:flex;align-items:center;gap:7px;height:42px;margin-bottom:-1px;border-bottom:2px solid transparent;color:var(--ink-2);font-weight:500}
.tabs a[aria-current]{border-color:var(--main);color:var(--ink)}

.table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.table th{height:38px;padding:0 var(--s4);border-bottom:1px solid var(--line);background:var(--sunken);color:var(--ink-2);font-size:var(--text-s);font-weight:500;text-align:left;white-space:nowrap}
.table td{height:var(--table-row,48px);padding:0 var(--s4);border-bottom:1px solid var(--line);white-space:nowrap}
.table tbody tr:last-child td{border-bottom:0}
.table tbody tr:hover{background:var(--hover)}
.table tr[aria-selected=true]{background:var(--main-soft)}
.table .right{text-align:right}
.panel>.table:first-child th:first-child{border-top-left-radius:var(--corner)}
.panel>.table:first-child th:last-child{border-top-right-radius:var(--corner)}
.list>*{display:flex;align-items:center;gap:var(--s3);min-height:var(--list-row,56px);padding:var(--s2) var(--s4);border-bottom:1px solid var(--line)}
.list>:last-child{border-bottom:0}
.list>[aria-current]{background:var(--main-soft)}
:is(.list>[aria-current],tr[aria-selected=true]) :is(.status,.tag){background:var(--surface)}
.list .grow,.grow{flex:1;min-width:0}
.board{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:var(--s4);align-items:start}
.board>*{display:flex;min-width:0;flex-direction:column;gap:var(--s3)}
.card{display:block;padding:var(--s3);border:1px solid var(--line);border-radius:var(--corner);background:var(--surface);box-shadow:var(--shadow-1)}
.card[aria-current]{border-color:var(--main);box-shadow:0 0 0 1px var(--main)}
.card>.row{flex-wrap:wrap;margin-top:10px;font-size:var(--text-s);white-space:nowrap}
.pair{display:flex;justify-content:space-between;gap:var(--s4);padding:7px 0}
.pair>:first-child{color:var(--ink-2)}
.pair>:last-child{font-variant-numeric:tabular-nums;text-align:right}
.pair.total{margin-top:6px;padding-top:12px;border-top:1px solid var(--line);font-weight:600}
.pair.total>:first-child{color:inherit}

.status,.tag{display:inline-flex;align-items:center;gap:6px;height:22px;padding:0 8px;border-radius:99px;background:var(--sunken-2);color:var(--ink-2);font-size:var(--text-xs);font-weight:500;white-space:nowrap}
.status::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.tag{border-radius:6px}
:is(.stack,.panel-body,.details,.card,.grid)>:is(.status,.tag){align-self:flex-start;justify-self:start}
:is(.status,.tag,.notice,.delta).good{background:var(--good-soft);color:var(--good-text)}
:is(.status,.tag,.notice,.delta).warn{background:var(--warn-soft);color:var(--warn-text)}
:is(.status,.tag,.notice,.delta).bad{background:var(--bad-soft);color:var(--bad-text)}
:is(.status,.tag,.notice,.delta).main{background:var(--main-soft);color:var(--main-text)}
.stat{display:flex;flex-direction:column;gap:6px;padding:var(--s4)}
.stat>:first-child{color:var(--ink-2);font-size:var(--text-s);font-weight:500}
.stat .value{font-size:var(--title);font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.02em;line-height:1.2}
.stats{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column}
.stats .stat+.stat{border-left:1px solid var(--line)}
.delta{display:inline-flex;align-items:center;gap:3px;color:var(--ink-2);font-size:var(--text-s);font-weight:500}
.delta.good,.delta.bad{background:none}
.delta [data-icon]{width:14px;height:14px}
.avatar{--tone:215;display:grid;flex:none;width:30px;height:30px;place-items:center;border-radius:50%;background:oklch(.91 .045 var(--tone));color:oklch(.38 .08 var(--tone));font-size:11.5px;font-weight:600;letter-spacing:0}
.avatar.small{width:24px;height:24px;font-size:11px}
.avatar.large{width:44px;height:44px;font-size:15px}
.avatar[data-tone="2"]{--tone:155}.avatar[data-tone="3"]{--tone:75}.avatar[data-tone="4"]{--tone:20}.avatar[data-tone="5"]{--tone:300}.avatar[data-tone="6"]{--tone:255}
.avatars{display:flex}.avatars .avatar{box-shadow:0 0 0 2px var(--surface)}.avatars .avatar+.avatar{margin-left:-8px}
.tile{display:grid;flex:none;width:36px;height:36px;place-items:center;border-radius:var(--corner-s);background:var(--sunken-2);color:var(--ink-2)}
.tile.main{background:var(--main-soft);color:var(--main-text)}
.photo{position:relative;overflow:hidden;min-height:40px;border-radius:var(--corner);background:radial-gradient(120% 90% at 15% 10%,oklch(.93 .04 var(--p1,95)),transparent 60%),radial-gradient(90% 110% at 95% 25%,oklch(.76 .075 var(--p2,220)),transparent 62%),linear-gradient(165deg,oklch(.86 .045 var(--p2,220)) 20%,oklch(.52 .06 var(--p3,200)))}
.photo[data-tone="2"]{--p1:70;--p2:30;--p3:350}.photo[data-tone="3"]{--p1:120;--p2:155;--p3:170}.photo[data-tone="4"]{--p1:80;--p2:75;--p3:50}.photo[data-tone="5"]{--p1:330;--p2:285;--p3:265}.photo[data-tone="6"]{--p1:220;--p2:250;--p3:260}
.photo img{width:100%;height:100%;object-fit:cover}
.notice{display:flex;align-items:flex-start;gap:10px;padding:var(--s3) var(--s4);border-radius:var(--corner);background:var(--sunken-2)}
.notice>[data-icon]{margin-top:2px;width:18px;height:18px}
.notice .grow{color:var(--ink)}
.empty{display:flex;flex-direction:column;align-items:center;gap:var(--s2);padding:var(--s8) var(--s6);text-align:center}
.empty p{max-width:44ch;color:var(--ink-2)}
.empty .tile{width:44px;height:44px;margin-bottom:var(--s1)}
.empty .btn{margin-top:var(--s3)}
.progress{overflow:hidden;height:6px;border-radius:99px;background:var(--sunken-2)}
.progress>*{height:100%;border-radius:inherit;background:var(--main)}
.skeleton{height:12px;border-radius:6px;background:linear-gradient(90deg,var(--sunken-2) 25%,var(--sunken) 50%,var(--sunken-2) 75%) 0/200% 100%;animation:wait 1.4s linear infinite}
@keyframes wait{to{background-position:-200% 0}}
.kbd{display:inline-grid;min-width:20px;height:20px;padding:0 5px;place-items:center;border:1px solid var(--line-2);border-radius:5px;background:var(--surface);color:var(--ink-3);font-size:11px}
.steps{display:flex;align-items:center;gap:var(--s3);color:var(--ink-3);font-size:var(--text-s);font-weight:500}
.steps>*{display:flex;align-items:center;gap:8px}
.steps>*+*::before{content:"";width:28px;height:1px;margin-right:4px;background:var(--line-2)}
.steps b{display:grid;width:22px;height:22px;place-items:center;border-radius:50%;background:var(--sunken-2);font-size:12px;font-weight:600}
.steps [aria-current]{color:var(--ink)}
.steps [aria-current] b,.steps .done b{background:var(--main);color:var(--on-main)}
.backdrop{position:fixed;inset:0;display:grid;place-items:center;padding:var(--s6);background:rgb(12 14 18/.42)}
.dialog{width:min(480px,100%);border-radius:var(--corner-l);background:var(--raised);box-shadow:var(--shadow-3)}
.dialog>header{padding:var(--s5) var(--s5) var(--s2)}
.dialog>header p{margin-top:6px;color:var(--ink-2)}
.dialog>div{padding:var(--s3) var(--s5)}
.dialog>footer{display:flex;justify-content:flex-end;gap:var(--s2);padding:var(--s4) var(--s5) var(--s5)}
.menu{width:max-content;min-width:200px;padding:5px;border:1px solid var(--line);border-radius:calc(var(--corner-s) + 4px);background:var(--raised);box-shadow:var(--shadow-2)}
.menu>*{display:flex;align-items:center;gap:10px;height:34px;padding:0 10px;border-radius:var(--corner-s)}
.menu>:hover,.menu>[aria-current]{background:var(--hover)}
.menu>hr{height:1px;margin:5px -5px;padding:0;border:0;border-radius:0;background:var(--line)}
.menu [data-icon]{width:16px;height:16px;color:var(--ink-3)}
.toast{position:fixed;right:var(--s6);bottom:var(--s6);display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:var(--corner);background:var(--ink);color:var(--canvas);box-shadow:var(--shadow-2)}
.events{display:flex;flex-direction:column}
.events>*{position:relative;display:flex;gap:var(--s3);padding-bottom:var(--s4)}
.events>:not(:last-child)::before{content:"";position:absolute;top:26px;bottom:-2px;left:12.5px;width:1px;background:var(--line-2)}
.events .dot{display:grid;flex:none;width:26px;height:26px;place-items:center;border-radius:50%;background:var(--sunken-2);color:var(--ink-2)}
.events .dot [data-icon]{width:14px;height:14px}

.chart{display:block;width:100%;height:220px;color:var(--ink-3);font-size:11.5px}
.chart svg{width:100%;height:100%;overflow:visible}
.chart.spark{height:36px}
.legend{display:flex;gap:var(--s4);color:var(--ink-2);font-size:var(--text-s)}
.legend>*{display:flex;align-items:center;gap:6px}
.legend>*::before{content:"";width:8px;height:8px;border-radius:2px;background:var(--c,var(--chart-1))}
.legend>:has(>:empty:not([data-icon]))::before{display:none}
.legend>:nth-child(2){--c:var(--chart-2)}.legend>:nth-child(3){--c:var(--chart-3)}.legend>:nth-child(4){--c:var(--chart-4)}

.phone{position:relative;display:flex;flex-direction:column;height:100vh;overflow:hidden}
.phone-status{display:flex;flex:none;align-items:center;gap:5px;height:50px;padding:6px 28px 0;font-size:16px;font-weight:600}
.phone-status>:first-child{flex:1}
.phone-status [data-icon]{width:17px;height:17px}
.phone-bar{display:flex;flex:none;align-items:center;gap:var(--s2);min-height:48px;padding:0 var(--s4)}
.phone-bar h2{flex:1;font-size:17px;text-align:center}
.phone-bar .btn.icon{border:0;background:none;box-shadow:none;width:44px;height:44px;margin:0 -10px;color:var(--main-text)}
.phone-bar .btn.icon [data-icon]{width:23px;height:23px}
.phone-body{display:flex;flex:1;min-height:0;flex-direction:column;gap:var(--s5);padding:var(--s2) var(--s4) var(--s6);overflow:auto}
.phone-body h1{font-size:var(--title)}
.group{overflow:hidden;flex:none;border-radius:var(--corner);background:var(--surface);box-shadow:var(--shadow-1)}
.group>*{position:relative;display:flex;align-items:center;gap:var(--s3);min-height:52px;padding:10px var(--s4)}
.group>*+*::before{content:"";position:absolute;top:0;right:0;left:var(--s4);height:1px;background:var(--line)}
.group [data-icon=chevron-right]{width:18px;height:18px;color:var(--ink-3)}
.group-title{margin:0 var(--s4) calc(-1*var(--s3));color:var(--ink-2);font-size:var(--text-s)}
.phone-foot{flex:none;padding:var(--s3) var(--s4) 34px;border-top:1px solid var(--line);background:var(--surface)}
.phone-foot .btn{width:100%}
.tabbar{display:flex;flex:none;padding:8px 6px 30px;border-top:1px solid var(--line);background:var(--surface)}
.tabbar a{display:flex;flex:1;flex-direction:column;align-items:center;gap:3px;color:var(--ink-3);font-size:11px;font-weight:500}
.tabbar a [data-icon]{width:24px;height:24px}
.tabbar a[aria-current]{color:var(--main-text)}
.sheet{position:absolute;right:0;bottom:0;left:0;padding:10px var(--s4) 34px;border-radius:22px 22px 0 0;background:var(--raised);box-shadow:var(--shadow-3)}
.sheet::before{content:"";display:block;width:36px;height:5px;margin:0 auto var(--s4);border-radius:9px;background:var(--line-3)}
.chips{display:flex;gap:8px;overflow:hidden}
.chip{display:inline-flex;flex:none;align-items:center;gap:6px;height:36px;padding:0 14px;border:1px solid var(--line-2);border-radius:99px;background:var(--surface);font-size:var(--text-s);font-weight:500}
.chip[aria-pressed=true]{border-color:transparent;background:var(--ink);color:var(--canvas)}

.wrap{width:min(1120px,100% - 64px);margin-inline:auto}
.site-top{display:flex;align-items:center;gap:var(--s8);height:76px}
.site-top nav{display:flex;flex:1;gap:var(--s6);color:var(--ink-2);font-size:var(--text-s);font-weight:500}
.site-top nav [aria-current]{color:var(--ink)}
.display{font-family:var(--font-display);font-size:var(--display);font-weight:600;letter-spacing:-.035em;line-height:1.04}
.lead{color:var(--ink-2);font-size:calc(var(--text-l) + 1px);line-height:1.5}
.section{padding-block:var(--s10)}
.section h2{font-family:var(--font-display);font-size:var(--title);letter-spacing:-.025em}
.site-foot{padding-block:var(--s8);border-top:1px solid var(--line);color:var(--ink-2);font-size:var(--text-s)}
.price{font-size:var(--text-l);font-weight:600;font-variant-numeric:tabular-nums}
`;
