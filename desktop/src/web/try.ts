// The page around the browser version's edge: what to try, what the app adds, and the way to buy.
// Drawn behind the edge (z-index -1), so the bar and the panel stay on top as on a real screen.
// The app-window view (?w=home) gets a slim bar instead.

const home = new URLSearchParams(location.search).get("w") === "home";
const mac = /Mac/.test(navigator.platform);
const keys = mac ? "⌘ + Shift + N" : "Win + Shift + N";
const BUY = "/#pricing";

function count(ev: string) {
  try {
    navigator.sendBeacon("/v1/gate", ev);
  } catch {}
}

const css = `
@font-face{font-family:"Instrument Serif";src:url(/assets/instrument-serif.woff2) format("woff2");font-display:swap}
@font-face{font-family:"Instrument Serif";font-style:italic;src:url(/assets/instrument-serif-italic.woff2) format("woff2");font-display:swap}
.try{position:fixed;inset:0;z-index:-1;background:#f4efe6;color:#1d1b19;font:16px/1.5 Figtree,system-ui,sans-serif;display:grid;place-items:center;padding:24px 120px 24px 24px}
.try .in{max-width:620px}
.try .logo{display:inline-flex;align-items:center;gap:8px;font-weight:700;color:inherit;text-decoration:none}
.try .logo i{width:18px;height:18px;border-radius:5px;background:#1d1b19;position:relative}
.try .logo i::after{content:"";position:absolute;right:3px;top:3px;bottom:3px;width:4px;border-radius:2px;background:#f5a524}
.try h1{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-size:clamp(44px,6.4vw,84px);line-height:.98;letter-spacing:-.02em;margin:22px 0 14px}
.try h1 em{font-style:italic}
.try ol{margin:0 0 22px;padding:0 0 0 20px;color:#3a3732}
.try ol li{margin:4px 0}
.try .app{border:1px solid #e4ddd0;border-radius:14px;background:#fff;padding:16px 18px;margin:0 0 18px}
.try .app b{display:block;margin-bottom:4px}
.try .row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.try .buy{display:inline-block;background:#1d1b19;color:#fff;text-decoration:none;font-weight:600;border-radius:12px;padding:12px 18px}
.try .buy:hover{background:#000}
.try .fine{font-size:13.5px;color:#6b6760}
.try .arrow{position:fixed;right:34px;top:50%;transform:translateY(-50%);font-size:14px;color:#6b6760;display:flex;align-items:center;gap:8px;animation:nudge 1.6s ease-in-out infinite}
@keyframes nudge{50%{transform:translate(8px,-50%)}}
@media (prefers-reduced-motion:reduce){.try .arrow{animation:none}}
.try-bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;background:#1d1b19;color:#fff;border-radius:12px;padding:8px 8px 8px 14px;display:flex;gap:12px;align-items:center;font:14px Figtree,system-ui,sans-serif}
.try-bar a{background:#fff;color:#1d1b19;text-decoration:none;font-weight:600;border-radius:8px;padding:5px 12px}
/* The desktop app sizes the edge window to a third of the screen; here the page is the screen. */
main:not(.standalone){position:fixed;top:0;bottom:0;right:0;width:min(560px,42vw)}
main.left:not(.standalone){right:auto;left:0}
@media (max-width:760px){main:not(.standalone){width:calc(100vw - 40px)}}
@media (max-width:760px){.try{padding:24px 70px 24px 20px}.try .arrow span{display:none}}
`;

function mount() {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
  document.title = "Try Sliptab in your browser · notes on the edge of your screen";
  if (home) {
    const bar = document.createElement("div");
    bar.className = "try-bar";
    bar.innerHTML = `<span>This is the Sliptab window, in your browser. Your notes stay in this browser.</span><a href="${BUY}">Get the app · 14 days free</a>`;
    document.body.append(bar);
    return;
  }
  const page = document.createElement("div");
  page.className = "try";
  page.innerHTML = `
    <div class="in">
      <a class="logo" href="/"><i></i>Sliptab</a>
      <h1>Try Sliptab <em>right here.</em></h1>
      <ol>
        <li>Move your mouse onto the thin bar at the right edge of this page.</li>
        <li>Hover a colored tab to read that note. Click it to edit, or tick a box.</li>
        <li>Write a note and pin it: it becomes a tab of its own.</li>
      </ol>
      <div class="app">
        <b>In the app, the bar sits on the edge of your whole screen.</b>
        It stays over every app you use, not just this tab, and <b style="display:inline">${keys}</b> opens it from anywhere.
        Sync to your phone and AI agents such as Claude come with Sliptab Sync.
      </div>
      <div class="row">
        <a class="buy" href="${BUY}">Try the app free for 14 days</a>
        <span class="fine">Once, for Windows, Mac and Linux. Full refund within 14 days.</span>
      </div>
      <p class="fine" style="margin-top:14px">Free, no sign-up. Notes you write here stay in this browser.</p>
    </div>
    <div class="arrow" aria-hidden="true"><span>Move here</span> →</div>`;
  document.body.prepend(page);
  page.querySelector(".buy")?.addEventListener("click", () => count("try_buy"));
  count("try_open");
}

if (document.readyState === "loading") addEventListener("DOMContentLoaded", mount);
else mount();
