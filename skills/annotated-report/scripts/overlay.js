// annotated-report notes layer. Injected by bridge.py into served HTML pages.
(() => {
  if (window.__arLoaded) return;
  window.__arLoaded = true;

  const PAGE = location.pathname;
  const TOKEN = document.currentScript?.dataset.arToken || document.querySelector("script[data-ar-token]")?.dataset.arToken || "";
  let state = { notes: [], replies: [] };
  let panelOpen = sessionStorage.getItem("__ar_panel") === "1";

  // ---------- styles
  // Arc tokens come from /__ar/arc.css (:root rewritten to :host by the bridge). The literal fallbacks in var()
  // are Arc's own values, so the overlay looks right even if that file is missing.
  const SHADOW_CSS = `
  :host { all: initial; display: block; color-scheme: light;
    --a-bg: var(--surface, oklch(100% 0 0)); --a-raised: var(--surface-raised, oklch(100% 0 0)); --a-muted: var(--surface-muted, oklch(97.8% 0 0));
    --a-fg: var(--foreground, oklch(15% 0 0)); --a-fg2: var(--text-secondary, oklch(46% 0 0)); --a-fg3: var(--text-muted, oklch(59% 0 0));
    --a-bd: var(--border, oklch(93.5% 0 0)); --a-bds: var(--border-strong, oklch(82% 0 0));
    --a-acc: var(--accent, oklch(33% 0 0)); --a-hl: oklch(88% .17 100); --a-sky: var(--tone-sky, oklch(51% .11 240)); --a-green: var(--tone-green, oklch(50% .12 162)); --a-teal: var(--tone-teal, oklch(50% .095 182));
    --a-rest: var(--shadow-resting, 0 1px 2px oklch(0% 0 0 / .035));
    --a-float: var(--shadow-floating, 0 20px 48px oklch(0% 0 0 / .105), 0 3px 10px oklch(0% 0 0 / .045));
    --a-ease: var(--ease-enter, cubic-bezier(.16,1,.3,1));
    --a-font: var(--font-body, "Inter Variable"), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    font-family: var(--a-font); font-size: var(--text-sm, .8125rem); line-height: 1.4; color: var(--a-fg); }
  :host([data-theme="dark"]) { color-scheme: dark; }
  @media (prefers-color-scheme: dark) { :host {
    --a-bg: var(--surface, oklch(21.5% 0 0)); --a-raised: var(--surface-raised, oklch(24% 0 0)); --a-muted: var(--surface-muted, oklch(26% 0 0));
    --a-fg: var(--foreground, oklch(96% 0 0)); --a-fg2: var(--text-secondary, oklch(77% 0 0)); --a-fg3: var(--text-muted, oklch(64% 0 0));
    --a-bd: var(--border, oklch(29% 0 0)); --a-bds: var(--border-strong, oklch(40% 0 0));
    --a-acc: var(--accent, oklch(80% 0 0)); --a-hl: oklch(82% .15 95); --a-sky: var(--tone-sky, oklch(79% .095 236)); --a-green: var(--tone-green, oklch(79% .14 162)); --a-teal: var(--tone-teal, oklch(79% .13 182));
    --a-rest: var(--shadow-resting, 0 1px 2px oklch(0% 0 0 / .18));
    --a-float: var(--shadow-floating, 0 20px 48px oklch(0% 0 0 / .5), 0 3px 10px oklch(0% 0 0 / .3)); } }
  *, *::before, *::after { box-sizing: border-box; }
  button { all: unset; box-sizing: border-box; cursor: pointer; font: inherit; font-size: var(--text-sm, .8125rem); line-height: 1; }
  button:focus-visible { outline: 2px solid var(--a-acc); outline-offset: 2px; }
  textarea { font: inherit; font-size: var(--text-sm, .8125rem); color: var(--a-fg); background: var(--a-muted); border: 1px solid var(--a-bd);
    border-radius: 10px; padding: 8px 10px; width: 100%; min-height: 64px; resize: vertical; display: block; transition: border-color .16s var(--a-ease); }
  textarea:focus { outline: none; border-color: var(--a-bds); box-shadow: 0 0 0 3px color-mix(in oklab, var(--a-acc) 10%, transparent); }
  textarea::placeholder { color: var(--a-fg3); }
  .btn { display: inline-flex; align-items: center; height: 28px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--a-bd);
    background: var(--a-bg); color: var(--a-fg); transition: background .16s var(--a-ease), border-color .16s var(--a-ease); }
  .btn:hover { background: var(--a-muted); border-color: var(--a-bds); }
  .btn.primary { background: var(--a-fg); border-color: var(--a-fg); color: var(--a-bg); }
  .btn.primary:hover { opacity: .88; }
  .btn.ghost { border-color: transparent; background: transparent; color: var(--a-fg2); padding: 0 8px; height: 24px; font-size: var(--text-xs, .75rem); }
  .btn.stop { color: var(--danger, oklch(53% .18 10)); }
  .btn.ghost:hover { background: var(--a-muted); color: var(--a-fg); }
  @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @keyframes slide { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
  @keyframes breathe { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
  .shimmer { display: inline-flex; align-items: center; gap: 5px; }
  .shimmer::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: breathe 2.4s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { .shimmer::before { animation: none; }
    #__ar-bar, #__ar-ctx, #__ar-panel, #__ar-toast, .thread { animation: none !important; } }

  [hidden] { display: none !important; }
  #__ar-bar { position: fixed; left: 0; right: 0; margin: 0 auto; bottom: 14px; width: min(640px, calc(100vw - 24px)); z-index: 2147483000;
    background: color-mix(in oklab, var(--a-bg) 82%, transparent); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    border: 1px solid var(--a-bd); border-radius: 16px; box-shadow: var(--a-rest); animation: rise .24s var(--a-ease);
    transition: box-shadow .2s var(--a-ease), background-color .2s var(--a-ease), right .24s var(--a-ease), width .24s var(--a-ease); }
  #__ar-bar.active { background: var(--a-bg); box-shadow: var(--a-float); }
  #__ar-bar.panel { right: 360px; width: min(640px, calc(100vw - 384px)); }
  #__ar-bar .row { display: flex; align-items: flex-end; gap: 2px; padding: 4px 4px 4px 12px; }
  #__ar-input { flex: 1; height: 32px; min-height: 0; max-height: 132px; resize: none; border: 0; border-radius: 0; background: transparent;
    padding: 7px 0; line-height: 18px; overflow-y: auto; }
  #__ar-input:focus { border: 0; box-shadow: none; }
  #__ar-bar:not(.active) #__ar-input::placeholder { color: var(--a-fg3); opacity: .8; }
  #__ar-bar .send-btn { height: 32px; display: none; } #__ar-bar.has-text .send-btn { display: inline-flex; }
  #__ar-bar button.tb { display: inline-flex; align-items: center; height: 32px; padding: 0 10px; border-radius: 10px; color: var(--a-fg3);
    transition: background .16s var(--a-ease), color .16s var(--a-ease); }
  #__ar-bar button.tb:hover { background: var(--a-muted); color: var(--a-fg); }
  #__ar-bar button.tb.on { background: var(--a-fg); color: var(--a-bg); }
  #__ar-bar .keys { margin-left: 6px; padding: 1px 5px; border-radius: 5px; border: 1px solid var(--a-bd); background: var(--a-muted);
    font: 500 10.5px/1.4 "Inter Variable", -apple-system, sans-serif; color: var(--a-fg3); }
  #__ar-ctx { --k: var(--a-hl); display: flex; align-items: center; gap: 6px; margin: 6px 6px 0; padding: 6px 4px 6px 10px; border-radius: 10px;
    background: var(--a-muted); border-left: 3px solid var(--k); animation: rise .16s var(--a-ease); }
  #__ar-ctx .txt { min-width: 0; flex: 1; }
  #__ar-ctx .lbl { font-size: var(--text-xs, .75rem); font-weight: 600; color: var(--a-fg2); }
  #__ar-ctx .qt { color: var(--a-fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #__ar-ctx .x { width: 24px; justify-content: center; padding: 0; }

  #__ar-panel { position: fixed; top: 0; right: 0; bottom: 0; width: 360px; z-index: 2147482999; background: var(--a-bg); color: var(--a-fg);
    border-left: 1px solid var(--a-bd); overflow: auto; padding: 14px 14px 88px; box-shadow: var(--a-float); animation: slide .24s var(--a-ease); }
  #__ar-panel .head { display: flex; justify-content: space-between; align-items: center; }
  #__ar-panel h3 { font-size: var(--text-xs, .75rem); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; color: var(--a-fg3); margin: 18px 0 8px; }
  .item { background: var(--a-raised); border: 1px solid var(--a-bd); border-radius: 14px; padding: 10px 12px; margin-bottom: 8px; box-shadow: var(--a-rest); }
  .meta { font-size: var(--text-xs, .75rem); color: var(--a-fg3); margin-bottom: 4px; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .note { color: var(--a-fg2); border-left: 2px solid var(--a-bds); padding-left: 8px; margin-bottom: 6px; white-space: pre-wrap; }
  .text { white-space: pre-wrap; line-height: 1.45; }
  .jump { color: var(--a-fg); cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .badge { font-size: 10.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; padding: 2px 7px; border-radius: 999px;
    background: color-mix(in oklab, var(--b, var(--a-fg3)) 14%, transparent); color: var(--b, var(--a-fg2)); }
  .badge.answer { --b: var(--a-green); } .badge.change { --b: var(--a-teal); } .badge.wait { --b: var(--a-sky); }
  .__ar-code { background: var(--a-muted); padding: 0 4px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: .92em; }

  .thread { margin: 6px 0; border-radius: 12px; border: 1px solid var(--a-bd); background: var(--a-bg); box-shadow: var(--a-rest);
    animation: rise .24s var(--a-ease); transition: border-color .16s var(--a-ease), box-shadow .16s var(--a-ease); }
  :host(.focus) .thread { border-color: var(--a-bds); box-shadow: var(--a-float); }
  .mini { display: flex; align-items: center; gap: 8px; padding: 6px 10px; cursor: pointer; min-width: 0; }
  .avatar { flex: none; width: 20px; height: 20px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600;
    background: color-mix(in oklab, var(--c, var(--a-green)) 14%, transparent); color: var(--c, var(--a-green)); }
  .thread.change { --c: var(--a-teal); }
  .tag { flex: none; font-size: 10.5px; font-weight: 600; color: var(--a-fg3); }
  .who { flex: none; font-weight: 600; color: var(--a-fg); font-size: var(--text-sm, .8125rem); }
  .sum { min-width: 0; flex: 1; color: var(--a-fg2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mini .meta { flex: 1; margin: 0; }
  .mini.pin { gap: 4px; height: 26px; padding: 0 3px; border-radius: 13px; border: 1px solid var(--a-bds); background: var(--a-bg); color: var(--a-fg);
    box-shadow: var(--a-float); font: inherit; animation: rise .24s var(--a-ease); transition: border-color .16s var(--a-ease), transform .16s var(--a-ease); }
  .mini.pin .tag { padding-right: 5px; color: var(--a-fg2); }
  .mini.pin:hover, :host(.focus) .mini.pin { border-color: var(--c, var(--a-green)); transform: scale(1.08); }
  .mini.pin.change { --c: var(--a-teal); }
  .chev { flex: none; width: 28px; height: 28px; margin: -2px -4px -2px 0; padding: 0; border-radius: 8px; display: flex; align-items: center; justify-content: center;
    background: var(--a-muted); color: var(--a-fg); border: 1px solid var(--a-bds); cursor: pointer; transition: background .16s var(--a-ease), color .16s var(--a-ease); }
  .chev:hover { background: var(--a-fg); color: var(--a-bg); }
  .body { padding: 0 12px 10px 38px; min-width: 0; }
  .actions { margin-top: 6px; }

  #__ar-toast { position: fixed; left: 0; right: 0; margin: 0 auto; width: max-content; max-width: calc(100vw - 32px); bottom: 76px; z-index: 2147483002; background: var(--a-fg); color: var(--a-bg);
    padding: 8px 12px; border-radius: 12px; box-shadow: var(--a-float); animation: rise .16s var(--a-ease); }
  `;
  // Page-level marks (area boxes, snap ghost, sparks) must sit in the page, so they carry literal Arc tone values.
  const PAGE_CSS = `
  ar-box, ar-snap, ar-spark, ar-pin, ar-hint { --v: oklch(51% .11 240); --ink: oklch(33% 0 0); --t: oklch(50% .095 182); --g: oklch(50% .12 162);
    --on: #fff; --pill: #fff; --pill-fg: oklch(34% 0 0); --pill-bd: oklch(91.5% 0 0); --pill-sh: 0 1px 2px oklch(0% 0 0 / .06), 0 4px 12px oklch(0% 0 0 / .06);
    --ease: cubic-bezier(.16,1,.3,1); font-family: "Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  @media (prefers-color-scheme: dark) { ar-box, ar-snap, ar-spark, ar-pin, ar-hint { --v: oklch(79% .095 236); --ink: oklch(80% 0 0); --t: oklch(79% .13 182); --g: oklch(79% .14 162);
    --on: oklch(19% 0 0); --pill: oklch(24% 0 0); --pill-fg: oklch(86% 0 0); --pill-bd: oklch(32% 0 0); --pill-sh: 0 4px 12px oklch(0% 0 0 / .4); } }
  ar-card { display: flow-root; } ar-card.pin { position: absolute; z-index: 2147482001; } ar-card.pop { position: absolute; z-index: 2147482002; }
  ar-box.reply b, ar-box.change b { display: none; }
  li > ar-card, td > ar-card, dd > ar-card { padding-top: 2px; }
  ar-spacer { display: block; height: 76px; }
  ::highlight(ar-hl), ::highlight(ar-hl-draft) { background-color: rgba(255, 255, 60, .4); }
  ::highlight(ar-hl-wait) { background-color: rgba(255, 255, 60, .4); text-decoration: underline dotted rgba(120, 110, 0, .8); text-underline-offset: 3px; }
  ::highlight(ar-hl-focus) { background-color: rgba(156, 230, 255, .5); }
  @media (prefers-color-scheme: dark) { ::highlight(ar-hl), ::highlight(ar-hl-draft), ::highlight(ar-hl-wait) { background-color: rgba(250, 220, 50, .3); }
    ::highlight(ar-hl-focus) { background-color: rgba(120, 200, 255, .35); } }
  ar-box.reply, ar-box.change { outline: none; background: color-mix(in oklab, var(--c) 5%, transparent); transition: outline-color .16s, background-color .16s; }
  ar-box.reply b, ar-box.change b { top: -9px; left: auto; right: -9px; min-width: 18px; height: 18px; font-size: 10px; padding: 0 5px; }
  ar-box.focus { outline: 1.5px solid var(--c); background: color-mix(in oklab, var(--c) 7%, transparent); }
  ar-pin { position: absolute; z-index: 2147482000; background: var(--ink); color: var(--on); font-size: 11px; font-weight: 600;
    min-width: 20px; height: 20px; border-radius: 10px; display: flex; align-items: center; justify-content: center; padding: 0 5px;
    pointer-events: none; box-shadow: var(--pill-sh); }
  ar-box { --c: var(--v); box-sizing: border-box; position: absolute; z-index: 2147481999; outline: 1.5px solid var(--c); outline-offset: 3px; background: color-mix(in oklab, var(--c) 6%, transparent);
    pointer-events: none; border-radius: 8px; display: block; transition: outline-color .24s var(--ease), background-color .24s var(--ease), opacity .16s; }
  ar-box.reply { --c: var(--g); } ar-box.change { --c: var(--t); }
  ar-box b { position: absolute; top: -13px; left: -13px; background: var(--c); color: var(--on); font: 600 11px "Inter Variable", -apple-system, sans-serif; min-width: 20px; height: 20px;
    border-radius: 10px; display: flex; align-items: center; justify-content: center; padding: 0 6px; box-shadow: var(--pill-sh); }
  ar-snap { position: absolute; z-index: 2147481998; display: block; pointer-events: none; border-radius: 8px;
    outline: 1.5px solid var(--v); outline-offset: 3px; background: color-mix(in oklab, var(--v) 7%, transparent); box-sizing: border-box;
    transition: left .2s var(--ease), top .2s var(--ease), width .2s var(--ease), height .2s var(--ease), opacity .16s; }
  ar-snap i em { display: block; font-weight: 400; font-style: normal; color: oklch(from var(--pill-fg) l c h / .6); }
  ar-snap i { position: absolute; top: -46px; left: 0; font: 500 11px/1.35 "Inter Variable", -apple-system, sans-serif; font-style: normal; color: var(--pill-fg); white-space: nowrap;
    background: var(--pill); border: 1px solid var(--pill-bd); padding: 5px 10px; border-radius: 10px; box-shadow: var(--pill-sh); }
  ar-box.dim { opacity: .35; }
  ar-hint { position: absolute; z-index: 2147482003; pointer-events: none; font: 500 12px/1.35 "Inter Variable", -apple-system, sans-serif; color: var(--pill-fg);
    background: var(--pill); border: 1px solid var(--pill-bd); padding: 5px 10px; border-radius: 10px; box-shadow: var(--pill-sh); white-space: nowrap;
    animation: __arhint .16s var(--ease); }
  @keyframes __arhint { from { opacity: 0; transform: translateY(4px); } }
  ar-box.snap { border-radius: 8px; }
  ar-box.wait { outline-style: dashed; background: color-mix(in oklab, var(--c) 4%, transparent); }
  ar-box.wait b, ar-box.working b { left: auto; right: -6px; white-space: nowrap; padding: 0 10px; height: 22px; top: -16px; font-weight: 500; border-radius: 11px;
    background: var(--pill); color: var(--pill-fg); border: 1px solid var(--pill-bd); gap: 6px; }
  ar-box.working { outline-style: solid; }
  ar-box.wait b { pointer-events: auto; cursor: pointer; }
  ar-box.wait b:hover { border-color: var(--pill-fg); }
  ar-box.wait b u { text-decoration: none; color: var(--v); font-weight: 500; }
  ar-box.stopped { outline-color: var(--pill-bd); } ar-box.stopped b::before { display: none; }
  ar-box.working b::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--v); animation: __arbreathe 2.4s ease-in-out infinite; }
  @keyframes __arbreathe { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }
  ar-box.snapping { transition: left .24s var(--ease), top .24s var(--ease), width .24s var(--ease), height .24s var(--ease), opacity .16s; opacity: 1; }
  ar-spark { position: absolute; z-index: 2147483003; display: block; pointer-events: none; width: 4px; height: 4px; border-radius: 50%;
    background: var(--v); opacity: .7; animation: __arspark .6s var(--ease) forwards; }
  @keyframes __arspark { to { transform: translate(var(--dx), var(--dy)) scale(0); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { ar-snap, ar-box, ar-box.snapping { transition: none; } ar-box.working b::before { animation: none; opacity: 1; } ar-spark { display: none; } }
  .__ar-areamode, .__ar-areamode * { cursor: crosshair !important; user-select: none !important; }
  .__ar-flash { animation: __arflash 1.6s cubic-bezier(.16,1,.3,1); }
  @keyframes __arflash { 0% { box-shadow: 0 0 0 3px oklch(51% .11 240 / .35); } 100% { box-shadow: 0 0 0 0 transparent; } }
  `;
  const style = document.createElement("style");
  style.textContent = PAGE_CSS;
  document.head.appendChild(style);

  // One shadow root per mounted piece; the host follows prefers-color-scheme so Arc's dark tokens apply.
  const themed = new Set();
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const paintTheme = () => themed.forEach((el) => el.isConnected ? el.setAttribute("data-theme", dark.matches ? "dark" : "light") : themed.delete(el));
  dark.addEventListener("change", paintTheme);
  function mount(host) {
    const sr = host.attachShadow({ mode: "open" });
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = "/__ar/arc.css";
    const st = document.createElement("style");
    st.textContent = SHADOW_CSS;
    sr.append(link, st);
    themed.add(host); host.setAttribute("data-theme", dark.matches ? "dark" : "light");
    return sr;
  }

  // ---------- helpers
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const kid of kids) if (kid != null) el.append(kid);
    return el;
  };
  // Plain text with `code` and **bold** only. Never inserts raw HTML.
  const rich = (text) => {
    const span = h("div", { class: "text" });
    String(text).split(/(`[^`]+`|\*\*[^*]+\*\*)/g).forEach((part) => {
      if (/^`[^`]+`$/.test(part)) span.append(h("code", { class: "__ar-code" }, part.slice(1, -1)));
      else if (/^\*\*[^*]+\*\*$/.test(part)) span.append(h("strong", {}, part.slice(2, -2)));
      else if (part) span.append(part);
    });
    return span;
  };
  const fmtIst = (iso) => {
    try {
      return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short",
        hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso)) + " IST";
    } catch { return iso; }
  };
  const isOurs = (el) => !!(el && el.closest && el.closest("#__ar, ar-card, ar-box, ar-snap, ar-spark, ar-pin, ar-spacer, ar-hint"));
  const toast = (msg) => {
    shadow.getElementById("__ar-toast")?.remove();
    const t = h("div", { id: "__ar-toast" }, msg);
    shadow.append(t);
    setTimeout(() => t.remove(), 3500);
  };

  const selectorFor = (el) => {
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      if (el.id && document.querySelectorAll("#" + CSS.escape(el.id)).length === 1) {
        parts.unshift("#" + CSS.escape(el.id));
        return parts.join(" > ");
      }
      let i = 1, sib = el;
      while ((sib = sib.previousElementSibling)) if (sib.tagName === el.tagName && !isOurs(sib)) i++;
      parts.unshift(el.tagName.toLowerCase() + ":nth-of-type(" + i + ")");
      el = el.parentElement;
    }
    return "body > " + parts.join(" > ");
  };
  const find = (sel) => { try { return sel ? document.querySelector(sel) : null; } catch { return null; } };

  // ---------- reply box: always at the bottom, like a chat app. Selecting text or an area fills its quote strip.
  const KEYS = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘⇧" : "Ctrl⇧";
  const btnAnnotate = h("button", { class: "tb", onclick: () => setArea(!areaMode),
    title: "Drag a box over any part of the page. Or hold " + KEYS + " and drag anywhere." }, "Annotate", h("kbd", { class: "keys" }, KEYS));
  const btnPanel = h("button", { class: "tb", onclick: () => { panelOpen = !panelOpen; sessionStorage.setItem("__ar_panel", panelOpen ? "1" : "0"); render(); } }, "Replies");
  const input = h("textarea", { id: "__ar-input", rows: "1", placeholder: "Select text or drag over a chart, then ask…" });
  const ctxBox = h("div", { id: "__ar-ctx", hidden: "" });
  const sendBtn = h("button", { class: "btn primary send-btn", title: "Send (Enter)" }, "Send ↵");
  const bar = h("div", { id: "__ar-bar" }, ctxBox, h("div", { class: "row" }, input, sendBtn, btnAnnotate, btnPanel));
  const root = h("div", { id: "__ar" });
  const shadow = mount(root);
  shadow.append(bar);
  document.body.append(root, h("ar-spacer", {}));

  let areaMode = false;
  function setArea(on) {
    areaMode = on;
    btnAnnotate.classList.toggle("on", on);
    btnAnnotate.replaceChildren(...(on ? ["Drag a box… (Esc)"] : ["Annotate", h("kbd", { class: "keys" }, KEYS)]));
    document.documentElement.classList.toggle("__ar-areamode", on);
  }

  // ctx = what the next message is about: {kind: "text"|"area"|"reply"|"edit", ...}. null = a general message.
  let ctx = null, sending = false, capturing = null;
  const autosize = () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 132) + "px";
    bar.classList.toggle("has-text", !!input.value.trim());
  };
  const settle = () => bar.classList.toggle("active", !!ctx || !!input.value.trim() || shadow.activeElement === input);
  input.addEventListener("input", autosize);
  input.addEventListener("focus", settle);
  input.addEventListener("blur", () => setTimeout(settle, 0));
  const dropDraft = (c) => { c?.box?.remove(); };
  function setCtx(c, text) {
    if (ctx && ctx !== c) dropDraft(ctx);
    ctx = c;
    const accent = { text: "var(--a-hl)", area: "var(--a-sky)", reply: "var(--a-green)", edit: "var(--a-fg3)" }[c.kind];
    const label = { text: "Highlighted text", area: c.area?.snapped ? "Snapped to " + c.area.snapped : (c.area?.areaName || "Selected area"),
                    reply: "Replying to Claude", edit: c.note?.delivered ? "Editing · Claude is working on this" : "Editing · waiting for Claude" }[c.kind];
    const line = c.kind === "text" ? "“" + c.quote + "”" : c.kind === "reply" ? String(c.reply.text).split("\n")[0]
      : c.kind === "edit" ? (c.note.name || nameOf(c.note.selector) || "General message") : "";
    ctxBox.style.setProperty("--k", accent);
    ctxBox.replaceChildren(...[
      h("div", { class: "txt" }, h("div", { class: "lbl" }, label), line ? h("div", { class: "qt" }, line) : null),
      c.kind === "edit" ? h("button", { class: "btn ghost stop", onclick: () => stopNote(c.note) }, c.note.delivered ? "Stop" : "Cancel request") : null,
      h("button", { class: "btn ghost x", title: "Remove (Esc)", onclick: () => clearCtx() }, "✕")].filter(Boolean));
    ctxBox.hidden = false;
    if (text !== undefined) input.value = text;
    autosize(); paintHighlights();
    input.focus(); input.setSelectionRange(input.value.length, input.value.length); settle();
  }
  function clearCtx() {
    if (!ctx) return;
    if (ctx.kind === "edit") { input.value = ""; autosize(); }
    dropDraft(ctx); ctx = null;
    ctxBox.hidden = true; ctxBox.replaceChildren();
    paintHighlights(); settle();
  }
  async function send() {
    if (capturing) await capturing;
    const text = input.value.trim();
    if (!text || sending) return;
    const c = ctx;
    let body;
    if (c?.kind === "edit") {
      if (text === c.note.note.trim()) { clearCtx(); return; }
      body = [{ op: "edit", target: c.note.id, note: text }];
    } else if (c?.kind === "reply") {
      body = [{ page: c.reply.page || PAGE, reply_to: c.reply.id, note: text }];
    } else if (c) {
      const el = c.el, a = c.area;
      body = [{ page: PAGE, selector: selectorFor(el), name: friendlyName(el), note: text,
        element_text: (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 400),
        ...(c.kind === "text" ? { quote: c.quote, prefix: c.prefix, suffix: c.suffix } :
          { ...(a.region ? { region: a.region } : {}), ...(a.snapped ? { snapped: true } : {}), items: a.items, shot: a.shot }) }];
    } else {
      body = [{ page: PAGE, note: text }];
    }
    sending = true; input.disabled = true; sendBtn.textContent = "Sending…"; bar.classList.add("sending");
    let res;
    try { res = await postOps(body); }
    catch (err) { toast("Send failed: " + err.message + ". Is the bridge running?"); return; }
    finally { sending = false; input.disabled = false; sendBtn.textContent = "Send ↵"; bar.classList.remove("sending"); }
    if (c?.kind === "edit") {
      const op = res.ops?.[0];
      toast(!op ? "That request is already closed." : op.applied ? "Note updated before Claude read it." : "Claude stops and starts again with your new note.");
    } else if (!c) toast("Sent. Claude answers on this page.");
    input.value = ""; autosize();
    if (ctx === c) clearCtx();
    input.blur();
    await refresh();
  }
  sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); return; }
    // ⌘C with nothing selected in the box copies the highlighted page text (focus moved here, so the page selection is gone).
    if ((e.metaKey || e.ctrlKey) && e.key === "c" && input.selectionStart === input.selectionEnd && ctx?.kind === "text") {
      e.preventDefault();
      navigator.clipboard?.writeText(ctx.quote).then(() => toast("Copied the highlighted text."), () => {});
    }
  });

  // Esc: the quote strip first, then the reply box, then open answers, then the Replies panel, then Annotate mode.
  function closePanel() { panelOpen = false; sessionStorage.setItem("__ar_panel", "0"); render(); }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (ctx) { clearCtx(); return; }
    if (shadow.activeElement === input) { input.blur(); return; }
    if (expanded.size) { expanded.clear(); renderCards(); return; }
    if (panelOpen) { closePanel(); return; }
    setArea(false); dragStart = null; dragBox?.remove(); dragBox = null; clearGhost();
  });
  document.addEventListener("click", (e) => {
    if (isOurs(e.target)) return;
    if (expanded.size) { expanded.clear(); renderCards(); }
    if (panelOpen) closePanel();
  });

  // Keep an area draft drawn on resize and scroll.
  function placeDraft() {
    if (ctx?.kind !== "area" || !ctx.box) return;
    const { el, area } = ctx, r = el.getBoundingClientRect();
    const rect = area.region ? { left: r.left + scrollX + area.region.x * r.width, top: r.top + scrollY + area.region.y * r.height, width: area.region.w * r.width, height: area.region.h * r.height }
      : { left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height };
    ctx.box.classList.remove("snapping");
    Object.assign(ctx.box.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
  }
  addEventListener("resize", placeDraft);

  // ---------- text: drag over text to quote it in the reply box, shown as a yellow highlight
  const BLOCK = "p,li,td,th,dd,dt,blockquote,pre,figcaption,caption,h1,h2,h3,h4,h5,h6,summary,label";
  const blockFor = (node) => {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return el?.closest(BLOCK) || el?.closest("div,section,article,main") || document.body;
  };
  document.addEventListener("mouseup", (e) => {
    if (e.button !== 0 || areaMode || hotkey(e) || isOurs(e.target)) return;
    setTimeout(captureSelection, 0);
  });
  function captureSelection() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const anc = range.commonAncestorContainer, ancEl = anc.nodeType === 1 ? anc : anc.parentElement;
    if (!ancEl || isOurs(ancEl) || ancEl.closest("input,textarea,select,[contenteditable='true'],[contenteditable='']")) return;
    const raw = range.toString();
    if (raw.trim().length < 2) return;
    const el = blockFor(anc);
    const pre = document.createRange();
    pre.selectNodeContents(el); pre.setEnd(range.startContainer, range.startOffset);
    const full = el.textContent || "";
    const start = pre.toString().length + (raw.length - raw.trimStart().length);
    const quote = raw.trim().slice(0, 1000);
    if (full.slice(start, start + quote.length) !== quote) return;
    setCtx({ kind: "text", el, quote, prefix: full.slice(Math.max(0, start - 32), start),
             suffix: full.slice(start + quote.length, start + quote.length + 32), range: rangeAt(el, start, start + quote.length) });
  }
  // A Range over characters [a, b) of el's text.
  function rangeAt(el, a, b) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    let pos = 0, n, started = false;
    while ((n = w.nextNode())) {
      const len = n.data.length;
      if (!started && a < pos + len) { r.setStart(n, a - pos); started = true; }
      if (started && b <= pos + len) { r.setEnd(n, b - pos); return r; }
      pos += len;
    }
    return null;
  }
  // Find a saved quote again: quote with its context first, then the quote alone.
  function textRange(x) {
    const el = find(x.selector);
    if (!el || !x.quote) return null;
    const full = el.textContent || "";
    let i = -1;
    if (x.prefix || x.suffix) {
      const j = full.indexOf((x.prefix || "") + x.quote + (x.suffix || ""));
      if (j >= 0) i = j + (x.prefix || "").length;
    }
    if (i < 0) i = full.indexOf(x.quote);
    return i < 0 ? null : rangeAt(el, i, i + x.quote.length);
  }
  const HL = typeof CSS !== "undefined" && !!CSS.highlights && typeof Highlight === "function";
  let hlItems = [], focusKey = null;
  function paintHighlights() {
    if (!HL) return;
    const sets = { "ar-hl": new Highlight(), "ar-hl-wait": new Highlight(), "ar-hl-draft": new Highlight(), "ar-hl-focus": new Highlight() };
    sets["ar-hl-focus"].priority = 2; sets["ar-hl-draft"].priority = 1;
    for (const it of hlItems) sets[it.wait ? "ar-hl-wait" : "ar-hl"].add(it.range);
    if (ctx?.kind === "text" && ctx.range) sets["ar-hl-draft"].add(ctx.range);
    for (const it of hlItems) if (focusKey && it.key === focusKey) sets["ar-hl-focus"].add(it.range);
    for (const [k, v] of Object.entries(sets)) CSS.highlights.set(k, v);
  }
  // Hovering a highlight or an answered area lights up its answer, and the other way round.
  function setFocus(key) {
    if (key === focusKey) return;
    focusKey = key;
    paintHighlights();
    document.querySelectorAll("ar-box.focus, ar-card.focus").forEach((x) => x.classList.remove("focus"));
    if (key) document.querySelectorAll(`ar-box[data-key="${key}"], ar-card[data-key="${key}"]`).forEach((x) => x.classList.add("focus"));
  }
  let hoverFrame = 0;
  document.addEventListener("mousemove", (e) => {
    if (dragStart || isOurs(e.target)) return;
    cancelAnimationFrame(hoverFrame);
    hoverFrame = requestAnimationFrame(() => {
      const inside = (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      let key = null;
      for (const it of hlItems) if (!key && [...it.range.getClientRects()].some(inside)) key = it.key;
      if (!key) for (const b of document.querySelectorAll("ar-box[data-key]")) if (!key && inside(b.getBoundingClientRect())) key = b.dataset.key;
      setFocus(key);
    });
  });

  // ---------- area mode: drag a box, capture what is inside it
  let dragStart = null, dragBox = null;
  // ⌘ + Shift (Ctrl + Shift off macOS) + drag annotates without the button.
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const hotkey = (e) => e.shiftKey && (MAC ? e.metaKey : e.ctrlKey);
  const hotCursor = (e) => document.documentElement.classList.toggle("__ar-areamode", areaMode || hotkey(e));
  document.addEventListener("keydown", hotCursor, true);
  document.addEventListener("keyup", hotCursor, true);
  addEventListener("blur", () => document.documentElement.classList.toggle("__ar-areamode", areaMode));
  function startDrag(x, y) {
    if (ctx) clearCtx();
    dragged = true;  // the click this drag makes must not reach the page
    dragStart = { x, y };
    dragBox = h("ar-box", {});
    document.body.append(dragBox);
  }
  // A plain drag that starts right on a chart, image or canvas draws a box too: there is no text to select there.
  // It starts only after the pointer moves, so a plain click still reaches the chart. Controls keep their own drag.
  const graphicAt = (el) => el && el.closest && !el.closest("a,button,input,select,textarea,label,[contenteditable],[draggable='true']," +
    "[role=button],[role=link],[role=slider],[role=scrollbar],[role=tab],[role=checkbox],[role=switch],[role=menuitem],[role=option],[role=textbox]")
    ? el.closest("svg, canvas, img, video, picture") : null;
  let pending = null, dragged = false;
  document.addEventListener("mousedown", (e) => {
    hideHint();
    if (isOurs(e.target) || e.button !== 0) return;
    // ⌥ + drag (Alt + drag) marks a free area anywhere; the release reads ⌥ again, so the box never snaps.
    const alt = e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
    if (areaMode || hotkey(e) || alt) { e.preventDefault(); e.stopPropagation(); return startDrag(e.pageX, e.pageY); }
    if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && graphicAt(e.target)) pending = { x: e.pageX, y: e.pageY };
  }, true);
  document.addEventListener("dragstart", (e) => { if (pending || dragStart) e.preventDefault(); }, true);
  document.addEventListener("mousemove", (e) => {
    if (!pending) return;
    if (!(e.buttons & 1)) { pending = null; return; }
    if (Math.hypot(e.pageX - pending.x, e.pageY - pending.y) < 6) return;
    getSelection()?.removeAllRanges();
    document.documentElement.classList.add("__ar-areamode");
    startDrag(pending.x, pending.y); pending = null;
  }, true);
  document.addEventListener("mouseup", () => { pending = null; }, true);

  // First few times the pointer rests on a chart, say that it can be dragged over.
  let hint = null, hintFor = null, hintTimer = 0;
  const hintsLeft = () => { try { return 3 - (+localStorage.getItem("__ar_hints") || 0); } catch { return 0; } };
  function hideHint() { clearTimeout(hintTimer); hint?.remove(); hint = null; }
  document.addEventListener("mousemove", (e) => {
    if (dragStart || pending || areaMode || e.buttons) return hideHint();
    const g = graphicAt(e.target);
    if (g !== hintFor) { hideHint(); hintFor = g; }
    if (!g || hint || hintsLeft() <= 0 || g.dataset.arHinted) return;
    clearTimeout(hintTimer);
    const x = e.pageX, y = e.pageY;
    hintTimer = setTimeout(() => {
      if (hintFor !== g || dragStart) return;
      g.dataset.arHinted = "1";
      try { localStorage.setItem("__ar_hints", String(4 - hintsLeft())); } catch {}
      hint = h("ar-hint", {}, "Drag to ask about this " + (g.matches("img, picture") ? "image" : "chart"));
      Object.assign(hint.style, { left: x + 14 + "px", top: y + 18 + "px" });
      document.body.append(hint);
    }, 500);
  }, true);
  let ghost = null, ghostFrame = 0;
  const clearGhost = () => { ghost?.remove(); ghost = null; dragBox?.classList.remove("dim"); };
  function previewSnap(box, free) {
    const t = free || box.width < 8 || box.height < 8 ? null : snapTarget(box);
    if (!t) return clearGhost();
    const r = t.getBoundingClientRect();
    if (!ghost) { ghost = h("ar-snap", {}, h("i", {})); document.body.append(ghost); }
    ghost.firstChild.replaceChildren("Snap to " + friendlyName(t), h("em", {}, "Hold ⌥ for a free area"));
    Object.assign(ghost.style, { left: r.left + scrollX + "px", top: r.top + scrollY + "px", width: r.width + "px", height: r.height + "px" });
    dragBox.classList.add("dim");
  }
  function sparkle(r) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, edge = i % 2 ? 1 : 0.6;
      const sp = h("ar-spark", {});
      const cx = r.left + scrollX + r.width / 2 + Math.cos(a) * r.width / 2 * edge;
      const cy = r.top + scrollY + r.height / 2 + Math.sin(a) * r.height / 2 * edge;
      Object.assign(sp.style, { left: cx + "px", top: cy + "px", animationDelay: (i % 4) * 30 + "ms" });
      sp.style.setProperty("--dx", Math.cos(a) * (8 + Math.random() * 10) + "px");
      sp.style.setProperty("--dy", Math.sin(a) * (8 + Math.random() * 10) + "px");
      document.body.append(sp);
      setTimeout(() => sp.remove(), 700);
    }
  }
  document.addEventListener("mousemove", (e) => {
    if (!dragStart) return;
    const x = Math.min(e.pageX, dragStart.x), y = Math.min(e.pageY, dragStart.y);
    const w = Math.abs(e.pageX - dragStart.x), hgt = Math.abs(e.pageY - dragStart.y);
    Object.assign(dragBox.style, { left: x + "px", top: y + "px", width: w + "px", height: hgt + "px" });
    cancelAnimationFrame(ghostFrame);
    const free = e.altKey;
    ghostFrame = requestAnimationFrame(() => previewSnap({ left: x - scrollX, top: y - scrollY, width: w, height: hgt }, free));
  }, true);
  document.addEventListener("mouseup", async (e) => {
    if (!dragStart) return;
    e.preventDefault(); e.stopPropagation();
    if (!areaMode) document.documentElement.classList.toggle("__ar-areamode", hotkey(e));
    const box = { left: Math.min(e.pageX, dragStart.x) - scrollX, top: Math.min(e.pageY, dragStart.y) - scrollY,
      width: Math.abs(e.pageX - dragStart.x), height: Math.abs(e.pageY - dragStart.y) };
    dragStart = null;
    cancelAnimationFrame(ghostFrame); clearGhost();
    if (box.width < 8 || box.height < 8) { dragBox.remove(); dragBox = null; return; }
    // send() waits for this, so Enter pressed while the area is still captured keeps the area.
    // captureArea animates dragBox onto a snapped section, so it is released only after.
    capturing = captureArea(box, e.altKey).then((area) => {
      const box_ = dragBox;
      dragBox = null;
      setCtx({ kind: "area", el: area.container, area, box: box_ });
    });
    await capturing; capturing = null;
  }, true);
  document.addEventListener("click", (e) => {
    const was = dragged; dragged = false;
    if ((areaMode || hotkey(e) || was) && !isOurs(e.target)) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // The chart (outermost svg, or canvas) under the box, looking through transparent overlays.
  function chartFor(box) {
    const pts = [[box.left + box.width / 2, box.top + box.height / 2], [box.left + 1, box.top + 1],
      [box.left + box.width - 1, box.top + 1], [box.left + 1, box.top + box.height - 1], [box.left + box.width - 1, box.top + box.height - 1]];
    for (const [x, y] of pts) {
      for (const el of document.elementsFromPoint(x, y)) {
        if (isOurs(el)) continue;
        const c = el instanceof HTMLCanvasElement ? el : el instanceof SVGElement ? (el.ownerSVGElement || (el instanceof SVGSVGElement ? el : null)) : null;
        if (!c) continue;
        const r = c.getBoundingClientRect();
        const iw = Math.min(r.right, box.left + box.width) - Math.max(r.left, box.left), ih = Math.min(r.bottom, box.top + box.height) - Math.max(r.top, box.top);
        if (r.width > 0 && r.height > 0 && iw > 0 && ih > 0 && iw * ih >= 0.25 * box.width * box.height) return c; // tiny icons do not count as the chart
      }
    }
    return null;
  }

  // Smallest page element that holds the whole box (and the chart under it, if any).
  function containerFor(box) {
    const holds = (r) => r.left <= box.left + 1 && r.top <= box.top + 1 && r.right >= box.left + box.width - 1 && r.bottom >= box.top + box.height - 1;
    const chart = chartFor(box);
    if (chart) {
      let el = chart;
      while (el.parentElement && el !== document.body && !holds(el.getBoundingClientRect())) el = el.parentElement;
      return el;
    }
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    let el = document.elementsFromPoint(cx, cy).find((x) => !isOurs(x) && x !== document.documentElement) || document.body;
    while (el.parentElement && el !== document.body && !holds(el.getBoundingClientRect())) el = el.parentElement;
    // Prefer the whole chart over one shape inside it.
    const c = el.closest && el.closest("svg, canvas");
    return c && !(c.ownerSVGElement) ? c : (el.ownerSVGElement ? el.ownerSVGElement : el);
  }

  // Short descriptions of the marks and labels inside the box.
  function itemsIn(container, box) {
    const hit = (r) => r.width + r.height > 0 && r.right > box.left && r.left < box.left + box.width && r.bottom > box.top && r.top < box.top + box.height;
    const out = [], seen = new Set();
    for (const el of container.querySelectorAll("*")) {
      if (out.length >= 30) break;
      if (isOurs(el) || el instanceof SVGSVGElement || /^(STYLE|SCRIPT|defs|clipPath|linearGradient|stop)$/i.test(el.tagName)) continue;
      if (!hit(el.getBoundingClientRect())) continue;
      const data = [...el.attributes].filter((a) => a.name.startsWith("data-") || a.name === "aria-label")
        .map((a) => `${a.name}=${a.value}`).join(" ");
      const title = el.querySelector(":scope > title")?.textContent?.trim() || "";
      const own = el.children.length ? "" : (el.textContent || "").trim().replace(/\s+/g, " ");
      const desc = [data, title, own && `"${own}"`].filter(Boolean).join(" ").slice(0, 160);
      if (desc && !seen.has(desc)) { seen.add(desc); out.push(`${el.tagName.toLowerCase()} ${desc}`); }
    }
    return out;
  }

  // Cropped PNG of the box, for charts (svg or canvas). Other areas get none.
  async function snapshot(container, box, chart = null) {
    try {
      container = chart || container;
      const cr = container.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      const out = document.createElement("canvas");
      out.width = Math.round(box.width * dpr); out.height = Math.round(box.height * dpr);
      const ctx = out.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, out.width, out.height);
      let src;
      if (container instanceof HTMLCanvasElement) {
        src = container;
      } else if (container instanceof SVGSVGElement) {
        const clone = container.cloneNode(true);
        const a = [container, ...container.querySelectorAll("*")], b = [clone, ...clone.querySelectorAll("*")];
        a.forEach((el, i) => { const cs = getComputedStyle(el);
          for (const p of ["fill", "stroke", "stroke-width", "opacity", "font-size", "font-family", "font-weight", "text-anchor", "dominant-baseline"]) b[i].style.setProperty(p, cs.getPropertyValue(p)); });
        clone.setAttribute("width", cr.width); clone.setAttribute("height", cr.height);
        clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
        src = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = url; });
        URL.revokeObjectURL(url);
      } else return "";
      const sx = (src.width || cr.width) / cr.width, sy = (src.height || cr.height) / cr.height;
      ctx.drawImage(src, (box.left - cr.left) * sx, (box.top - cr.top) * sy, box.width * sx, box.height * sy, 0, 0, out.width, out.height);
      const png = out.toDataURL("image/png");
      return png.length < 4_000_000 ? png : "";
    } catch { return ""; }
  }

  // The page element whose outline best matches the box, if close enough.
  const SNAP = 0.7;
  function snapTarget(box) {
    const area = (r) => Math.max(0, r.width) * Math.max(0, r.height);
    let best = null, bestScore = SNAP;
    for (const el of document.body.querySelectorAll("*")) {
      if (isOurs(el) || /^(SCRIPT|STYLE|BR|HR|title|defs|g)$/i.test(el.tagName)) continue;
      if (/^(slider|presentation)$/.test(el.getAttribute("role") || "") && !el.querySelector("svg, canvas") && !(el.textContent || "").trim()) {
        const cs = getComputedStyle(el);
        if (/^(transparent|rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\))$/.test(cs.backgroundColor) && cs.backgroundImage === "none") continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      const iw = Math.min(r.right, box.left + box.width) - Math.max(r.left, box.left);
      const ih = Math.min(r.bottom, box.top + box.height) - Math.max(r.top, box.top);
      if (iw <= 0 || ih <= 0) continue;
      const inter = iw * ih, iou = inter / (area(r) + area(box) - inter);
      const score = iou + (el.id ? 0.05 : 0) + (el instanceof SVGSVGElement || el instanceof HTMLCanvasElement ? 0.06 : 0); // prefer named sections on near ties
      if (score > bestScore) { best = el; bestScore = score; }
    }
    return best;
  }
  const clip = (t, n = 48) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const txt = (el) => (el.textContent || "").replace(/\s+/g, " ").trim();
  const headingFor = (el) => {
    const inner = el.querySelector && el.querySelector("h1,h2,h3,h4");
    if (inner && txt(inner)) return txt(inner);
    for (let cur = el; cur && cur !== document.body; cur = cur.parentElement) {
      for (let s = cur.previousElementSibling; s; s = s.previousElementSibling) {
        if (isOurs(s)) continue;
        if (/^H[1-6]$/.test(s.tagName) && txt(s)) return txt(s);
        const hh = s.querySelectorAll ? s.querySelectorAll("h1,h2,h3,h4") : [];
        if (hh.length && txt(hh[hh.length - 1])) return txt(hh[hh.length - 1]);
      }
    }
    return "";
  };
  const markKind = (el) => /^circle$/i.test(el.tagName) ? "Point" : /^path$/i.test(el.tagName) && /[aA]/.test(el.getAttribute("d") || "") ? "Slice" : "Bar";
  const markValue = (el) => {
    const t = el.querySelector && el.querySelector(":scope > title");
    const m = t && /^[^:]*:\s*(.+)$/.exec(txt(t));
    return m ? m[1] : (el.dataset.value || "");
  };
  function chartName(c) {
    const own = c.getAttribute("aria-label") || (c.querySelector && c.querySelector(":scope > title") ? txt(c.querySelector(":scope > title")) : "");
    const cap = c.closest && c.closest("figure") && c.closest("figure").querySelector("figcaption");
    return own || headingFor(c) || (cap ? txt(cap) : "");
  }
  function friendlyName(el) {
    let n;
    const tag = el.tagName.toLowerCase();
    if (el.dataset && el.dataset.label) {
      const v = markValue(el);
      n = markKind(el) + " " + el.dataset.label + (v ? " · " + v : "");
    } else if (tag === "svg" || tag === "canvas" || tag === "figure") {
      const c = chartName(el);
      n = c ? "Chart: " + c : "Chart";
    } else if (tag === "tr") {
      const c = el.querySelector("th,td");
      n = c && txt(c) ? "Row: " + txt(c) : "Row";
    } else if (tag === "table") {
      const c = el.querySelector("caption");
      const t = (c && txt(c)) || headingFor(el);
      n = t ? "Table: " + t : "Table";
    } else if (/^h[1-6]$/.test(tag)) {
      n = txt(el) ? "Heading: " + txt(el) : "Heading";
    } else {
      const hd = el.querySelector && el.querySelector("h1,h2,h3,h4");
      const t = hd && txt(hd) ? txt(hd) : clip(txt(el), 40);
      if (/^(section|article|div)$/.test(tag) && (el.id || hd) && t) n = "Section: " + t;
      else if (el.querySelector && el.querySelector("svg,canvas") && !t) { const c = chartName(el.querySelector("svg,canvas")); n = c ? "Chart: " + c : "Chart"; }
      else n = t ? "“" + clip(txt(el), 40) + "”" : "This area";
    }
    return clip(n);
  }
  function freeAreaName(container, box) {
    const marks = [...container.querySelectorAll("[data-label]")].filter((m) => {
      const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      return !isOurs(m) && cx >= box.left && cx <= box.left + box.width && cy >= box.top && cy <= box.top + box.height;
    });
    if (!marks.length) return "Selected area";
    const noun = markKind(marks[0]).toLowerCase();
    return clip(`Area with ${marks.length} ${noun}${marks.length > 1 ? "s" : ""}: ` + marks.map((m) => m.dataset.label).join(", "), 90);
  }
  const nameOf = (sel) => { const el = find(sel); return el ? friendlyName(el) : ""; };

  async function captureArea(box, free = false) {
    const snapped = free ? null : snapTarget(box);
    if (snapped) {
      const r = snapped.getBoundingClientRect();
      const rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      const chart = snapped instanceof HTMLCanvasElement || snapped instanceof SVGSVGElement ? snapped : snapped.ownerSVGElement;
      if (dragBox) {
        dragBox.classList.add("snapping");
        void dragBox.offsetWidth;
        Object.assign(dragBox.style, { left: r.left + scrollX + "px", top: r.top + scrollY + "px", width: r.width + "px", height: r.height + "px" });
        dragBox.classList.add("snap");
        setTimeout(() => sparkle(snapped.getBoundingClientRect()), 180);
        await new Promise((ok) => setTimeout(ok, 340));
      }
      return { container: snapped, region: null, snapped: friendlyName(snapped),
               items: itemsIn(snapped.parentElement || snapped, rect).slice(0, 30),
               shot: chart ? await snapshot(chart, rect) : "" };
    }
    const container = containerFor(box);
    const cr = container.getBoundingClientRect();
    const f = (v) => Math.round(v * 1000) / 1000;
    return {
      container, areaName: freeAreaName(container, box),
      region: { x: f((box.left - cr.left) / cr.width), y: f((box.top - cr.top) / cr.height),
                w: f(box.width / cr.width), h: f(box.height / cr.height) },
      items: itemsIn(container, box),
      shot: await snapshot(container, box, chartFor(box)),
    };
  }

  // Page position of a stored region, from its container.
  function regionRect(sel, region) {
    const el = find(sel);
    if (!el || !region) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left + scrollX + region.x * r.width, top: r.top + scrollY + region.y * r.height,
             width: region.w * r.width, height: region.h * r.height };
  }
  function drawBox(rect, cls, label) {
    const b = h("ar-box", { class: cls }, h("b", {}, label));
    Object.assign(b.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    document.body.append(b);
    return b;
  }

  // Edit, cancel or stop a note that is waiting for Claude or that Claude is working on.
  async function postOps(list) {
    const r = await fetch("/__ar/notes", { method: "POST", headers: { "Content-Type": "application/json", "X-AR-Token": TOKEN },
      body: JSON.stringify({ notes: list }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }
  async function stopNote(n) {
    try {
      const res = await postOps([{ op: "cancel", target: n.id }]);
      const op = res.ops[0];
      toast(!op ? "That request is already closed." : op.applied ? "Cancelled. Claude never saw it." : "Stopping Claude. It confirms on this page.");
    } catch (err) { toast("Could not stop: " + err.message + ". Is the bridge running?"); }
    if (ctx?.kind === "edit" && ctx.note.id === n.id) clearCtx();
    await refresh();
  }

  // ---------- rendering
  function render() {
    const unanswered = unansweredNotes();
    btnPanel.textContent = `Replies (${state.replies.length})` + (unanswered.length ? ` · ${unanswered.length} waiting` : "");
    btnPanel.classList.toggle("on", panelOpen);
    bar.classList.toggle("panel", panelOpen);
    renderCards(); renderPanel();
  }

  function unansweredNotes() {
    const answered = new Set(state.replies.map((r) => r.note_id).filter(Boolean));
    return state.notes.filter((n) => !answered.has(n.id));
  }

  const replyTo = (r) => setCtx({ kind: "reply", reply: r });
  const editNote = (n) => setCtx({ kind: "edit", note: n }, n.note);

  // An answer: a small pin at its mark until clicked, then a floating card with the full thread. Each has its own shadow root.
  const expanded = new Set();
  const chevronUp = () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    Object.entries({ width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2.5, "stroke-linecap": "round", "stroke-linejoin": "round" })
      .forEach(([k, v]) => svg.setAttribute(k, v));
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "m18 15-6-6-6 6");
    svg.append(path);
    return svg;
  };
  function makeCard(r, tag) {
    const card = h("ar-card", { "data-reply": r.id, "data-key": r.note_id || r.id });
    const sr = mount(card);
    const open = expanded.has(r.id);
    const first = String(r.text).split("\n")[0];
    const who = r.kind === "change" ? "Changed" : "Claude";
    const toggle = () => { open ? expanded.delete(r.id) : expanded.add(r.id); renderCards(); };
    const avatar = () => h("span", { class: "avatar" }, r.kind === "change" ? "✓" : "✦");
    card.classList.add(open ? "pop" : "pin");
    if (!open) {
      const pin = h("button", { class: "mini pin " + (r.kind || ""), title: who + ": " + first, "aria-label": "Show the answer" },
        avatar(), tag ? h("span", { class: "tag" }, tag) : null);
      pin.addEventListener("click", toggle);
      sr.append(pin);
    }
    const head = h("div", { class: "mini" },
      avatar(),
      tag ? h("span", { class: "tag" }, tag) : null,
      h("span", { class: "who" }, who),
      h("span", { class: "meta" }, fmtIst(r.time)),
      h("button", { class: "chev", title: "Collapse", "aria-label": "Collapse" }, chevronUp()));
    head.addEventListener("click", toggle);
    if (open) sr.append(h("div", { class: "thread " + (r.kind || "") + " open" }, head,
      h("div", { class: "body" },
        r.note ? h("div", { class: "note" }, "You: " + r.note) : null,
        rich(r.text),
        h("div", { class: "actions" }, h("button", { class: "btn ghost", onclick: () => replyTo(r) }, "Reply")))));
    card.addEventListener("mouseenter", () => setFocus(r.note_id || r.id));
    card.addEventListener("mouseleave", () => setFocus(null));
    return card;
  }

  const pageRect = (r) => ({ left: r.left + scrollX, top: r.top + scrollY, width: r.width, height: r.height });
  const markRect = (x) => {
    if (x.region) return regionRect(x.selector, x.region);
    const el = x.snapped && find(x.selector);
    return el ? pageRect(el.getBoundingClientRect()) : null;
  };
  // Where an answer belongs: the mark's page rect, and the pin's top-left (page px).
  // A box gets its pin on the top-right corner; quoted text gets it just after the end of the quote.
  function placeOf(r) {
    if (r.quote) {
      const range = textRange(r);
      if (range) {
        const rects = range.getClientRects(), last = rects[rects.length - 1] || range.getBoundingClientRect();
        return { rect: pageRect(range.getBoundingClientRect()), range, pin: { x: last.right + scrollX + 2, y: last.top + scrollY + last.height / 2 - 13 } };
      }
    }
    const el = find(r.selector);
    if (!el) return null;
    const rect = markRect(r) || pageRect(el.getBoundingClientRect());
    return { rect, pin: { x: rect.left + rect.width - 13, y: rect.top - 13 } };
  }

  function renderCards() {
    const ae = document.activeElement;
    if (ae && ae.tagName === "AR-CARD" && ae.shadowRoot?.activeElement?.value) return;
    document.querySelectorAll("ar-card").forEach((c) => c.remove());
    document.querySelectorAll("ar-box.reply, ar-box.change, ar-box.wait").forEach((b) => b.remove());
    hlItems = [];

    // 1. Measure everything in the page as it is without cards.
    const marks = [];  // {rect, draw(rect)}
    for (const nt of unansweredNotes()) {
      if (nt.page && nt.page !== PAGE) continue;
      if (nt.quote) {
        const range = textRange(nt);
        if (range) hlItems.push({ key: nt.id, range, wait: true });
        continue;
      }
      const rect = markRect(nt);
      if (rect) marks.push({ rect, draw: (rr) => drawWait(nt, rr) });
    }
    const placed = [];
    let n = 0;
    for (const r of state.replies) {
      if (!r.selector || (r.page && r.page !== PAGE)) continue;
      const p = placeOf(r);
      if (!p) continue;
      const key = r.note_id || r.id;
      let tag = "";
      if (p.range) { if (!hlItems.some((i) => i.key === key)) hlItems.push({ key, range: p.range }); }
      else if (r.region || r.snapped) {
        tag = "A" + (++n);
        const t = tag;
        marks.push({ rect: p.rect, draw: (rr) => {
          const b = drawBox(rr, (r.kind === "change" ? "change" : "reply") + (r.snapped ? " snap" : ""), t);
          b.dataset.reply = r.id; b.dataset.key = key;
        } });
      }
      placed.push({ r, p, card: makeCard(r, tag) });
    }

    // 2. Each answer is a small pin at its mark, so it never covers the page. Pins at the same spot step left.
    //    An open answer floats just below its pin (so the marked text stays visible), kept inside the viewport.
    const taken = [];  // page rects of placed pins
    placed.sort((a, b) => a.p.rect.top - b.p.rect.top);
    for (const { p, card } of placed) {
      document.body.append(card);
      const pinW = card.classList.contains("pin") ? card.offsetWidth : 26;
      let x = p.pin.x;
      const y = p.pin.y;
      while (taken.some((t) => x < t.x + t.w + 4 && x + pinW + 4 > t.x && Math.abs(t.y - y) < 26)) x -= 4;
      x = Math.max(scrollX + 4, Math.min(x, scrollX + innerWidth - pinW - 4));
      taken.push({ x, y, w: pinW });
      if (card.classList.contains("pop")) {
        const w = Math.min(360, innerWidth - 32);
        card.style.width = w + "px";
        Object.assign(card.style, { left: Math.max(scrollX + 16, Math.min(x + pinW - w, scrollX + innerWidth - w - 16)) + "px", top: y + 30 + "px" });
      } else {
        Object.assign(card.style, { left: x + "px", top: y + "px" });
      }
    }

    // 3. Draw the marks.
    for (const m of marks) m.draw(m.rect);
    if (focusKey) document.querySelectorAll(`ar-box[data-key="${focusKey}"], ar-card[data-key="${focusKey}"]`).forEach((x) => x.classList.add("focus"));
    paintHighlights();
  }
  function drawWait(nt, rr) {
    const label = nt.stopped ? "Stopping…" : nt.delivered ? "Claude is working on this" : "Sent · waiting for Claude";
    const b = drawBox(rr, "wait" + (nt.delivered ? " working" : "") + (nt.stopped ? " stopped" : "") + (nt.snapped ? " snap" : ""), label);
    if (nt.stopped) return;
    b.firstChild.append(h("u", {}, nt.delivered ? "Edit · Stop" : "Edit · Cancel"));
    b.firstChild.title = "Edit or " + (nt.delivered ? "stop" : "cancel") + " this request";
    b.firstChild.addEventListener("click", (e) => { e.stopPropagation(); editNote(nt); });
  }
  let resizeTimer = 0;
  addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderCards, 150); });

  function jump(sel) {
    const el = find(sel);
    if (!el) return toast("That element is no longer on the page.");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("__ar-flash"); void el.offsetWidth; el.classList.add("__ar-flash");
  }

  function renderPanel() {
    shadow.getElementById("__ar-panel")?.remove();
    if (!panelOpen) return;
    const panel = h("div", { id: "__ar-panel" },
      h("div", { class: "head" },
        h("strong", {}, "Notes and replies"),
        h("button", { class: "btn", onclick: closePanel }, "Close")));
    const waiting = unansweredNotes();
    if (waiting.length) {
      panel.append(h("h3", {}, `Waiting for Claude (${waiting.length})`));
      waiting.slice().reverse().forEach((n) => panel.append(h("div", { class: "item" },
        h("div", { class: "meta" }, h("span", { class: "badge wait" }, n.delivered ? h("span", { class: "shimmer" }, "Claude is working") : "sent"), fmtIst(n.time), n.selector && nameOf(n.selector) ? " · " + nameOf(n.selector) : "",
          n.selector ? h("span", { class: "jump", onclick: () => jump(n.selector) }, "show") : null),
        n.quote ? h("div", { class: "note" }, "“" + n.quote.slice(0, 160) + "”") : null,
        h("div", { class: "text" }, n.note, n.edited ? h("span", { class: "meta" }, " (edited)") : null),
        n.stopped ? h("div", { class: "meta" }, "Stopping…") : h("div", { class: "actions" },
          h("button", { class: "btn", onclick: () => editNote(n) }, "Edit"),
          h("button", { class: "btn stop", onclick: () => stopNote(n) }, n.delivered ? "Stop" : "Cancel")))));
    }
    panel.append(h("h3", {}, `Replies (${state.replies.length})`));
    if (!state.replies.length) panel.append(h("div", { class: "item" }, "No replies yet."));
    state.replies.slice().reverse().forEach((r) => panel.append(h("div", { class: "item" },
      h("div", { class: "meta" }, h("span", { class: "badge " + r.kind }, r.kind), fmtIst(r.time), r.selector && nameOf(r.selector) ? " · " + nameOf(r.selector) : "",
        r.selector && (!r.page || r.page === PAGE) ? h("span", { class: "jump", onclick: () => jump(r.selector) }, "show") : null),
      r.note ? h("div", { class: "note" }, "You: " + r.note) : null,
      rich(r.text),
      h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => replyTo(r) }, "Reply")))));
    shadow.append(panel);
  }

  async function refresh() {
    try {
      const r = await fetch("/__ar/state", { cache: "no-store" });
      if (r.ok) state = await r.json();
    } catch { /* bridge down; keep last state */ }
    render();
  }

  const es = new EventSource("/__ar/events");
  es.addEventListener("state", refresh);
  es.addEventListener("reload", () => location.reload());
  // React (or any framework) can swap the DOM under an anchored card; re-anchor cards after the page settles.
  const ourNode = (n) => n.nodeType === 1 ? isOurs(n) : !!(n.parentElement && isOurs(n.parentElement));
  let moTimer = 0;
  new MutationObserver((muts) => {
    if (muts.every((m) => [...m.addedNodes, ...m.removedNodes].every(ourNode))) return;
    clearTimeout(moTimer);
    moTimer = setTimeout(renderCards, 150);
  }).observe(document.body, { childList: true, subtree: true });
  refresh();
})();
