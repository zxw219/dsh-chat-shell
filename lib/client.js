/**
 * dsh-chat-shell — browser half.
 *
 * Paints a glass segmented switch into the window title bar:
 *
 *     [ ⬤ ▾ ]        Chat | Harness
 *
 * Harness is the untouched DeepSeek Harness interface. Chat covers the content
 * area with a real browser (<webview>) pointed at one of the configured AI
 * websites, and keeps every site mounted, so switching back and forth never
 * reloads a page and never interrupts an answer that is still streaming.
 *
 * The webview carrier comes from the DSH desktop shell:
 *
 *     window.dshDesktop.browser.acquire(workspace) -> { lease, partition }
 *
 * The shell only attaches a webview whose src is `about:blank#<lease>` and it
 * overwrites the web preferences itself; this file never tries to relax them.
 * When the bridge is missing (the browser-hosted DSH), the switch hides itself.
 */
window.__ModuleLoader__.load({
  id: "dsh-chat-shell",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    // ---------------------------------------------------------------- constants

    var STORE_KEY = "dsh-chat-shell:state";
    var CSS_ID = "dsh-chat-shell-style";

    var PRESET_SITES = [
      { id: "doubao", label: "豆包", url: "https://www.doubao.com/chat/" },
      { id: "chatgpt", label: "ChatGPT", url: "https://chatgpt.com/" },
      { id: "yuanbao", label: "腾讯元宝", url: "https://yuanbao.tencent.com/chat" }
    ];

    var CSS = [
      ".chat-shell-panel{position:fixed;inset:0;z-index:1050;display:flex;flex-direction:column;padding:40px 0 0 78px;box-sizing:border-box;background:var(--cs-bg);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .2s ease,visibility .2s ease}",
      ".chat-shell-panel.chat-shell-open{opacity:1;visibility:visible;pointer-events:auto}",
      ".chat-shell-sites{position:fixed;top:5px;right:110px;z-index:1200;-webkit-app-region:no-drag;transition:opacity .16s ease,transform .16s ease}",
      ".chat-shell-sites.chat-shell-sites-hidden{opacity:0;transform:translateX(-8px);pointer-events:none}",
      ".chat-shell-rail{position:fixed;left:8px;top:50%;transform:translateY(-50%) scale(1.3);transform-origin:left center;z-index:1200;display:flex;flex-direction:column;align-items:center;gap:5px;padding:6px;border-radius:16px;border:1px solid var(--cs-glass-border);background:var(--cs-pill);backdrop-filter:blur(22px) saturate(1.7);-webkit-backdrop-filter:blur(22px) saturate(1.7);box-shadow:var(--cs-shadow);-webkit-app-region:no-drag;transition:opacity .18s ease,transform .18s ease}",
      ".chat-shell-rail.chat-shell-rail-hidden{opacity:0;visibility:hidden;pointer-events:none;transform:translateY(-50%) scale(1.3) translateX(-6px)}",
      ".chat-shell-rail-btn{position:relative;width:34px;height:34px;padding:0;display:flex;align-items:center;justify-content:center;border-radius:10px;border:1px solid transparent;background:transparent;cursor:pointer;transition:background .14s ease,border-color .14s ease}",
      ".chat-shell-rail-btn:hover{background:var(--cs-hover)}",
      ".chat-shell-rail-btn.chat-shell-rail-current{background:var(--cs-active);border-color:var(--cs-border)}",
      ".chat-shell-rail-btn::after{content:attr(data-label);position:absolute;left:44px;top:50%;transform:translateY(-50%);white-space:nowrap;padding:4px 8px;border-radius:7px;font:500 11.5px/1.2 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);background:var(--cs-menu-bg);border:1px solid var(--cs-border);box-shadow:var(--cs-menu-shadow);opacity:0;pointer-events:none;transition:opacity .12s ease}",
      ".chat-shell-rail-btn:hover::after{opacity:1}",
      ".chat-shell-rail-img{width:22px;height:22px;object-fit:contain;border-radius:5px;display:block}",
      ".chat-shell-rail-letter{font:600 13px/1 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);opacity:.82}",
      ".chat-shell-rail-sep{width:18px;height:1px;flex:none;margin:2px 0;background:var(--cs-border)}",
      ".chat-shell-rail-plus{font:500 17px/1 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);opacity:.7}",
      ".chat-shell-rail-btn.chat-shell-rail-add{border:1px dashed var(--cs-border)}",
      ".chat-shell-rail-btn.chat-shell-rail-add:hover{border-color:var(--cs-glass-border);opacity:1}",
      ".chat-shell-rail-btn.chat-shell-rail-go{background:var(--cs-glass);border-color:var(--cs-glass-border)}",
      ".chat-shell-rail-btn.chat-shell-rail-go:hover{background:var(--cs-active)}",
      ".chat-shell-rail{user-select:none;-webkit-user-select:none;touch-action:none}",
      ".chat-shell-rail-btn.chat-shell-rail-site{cursor:grab;touch-action:none;-webkit-user-drag:none}",
      ".chat-shell-rail-btn.chat-shell-rail-site.chat-shell-rail-dragging{opacity:.45;background:var(--cs-active);border-color:var(--cs-border);cursor:grabbing}",
      ".chat-shell-rail-btn.chat-shell-rail-site.chat-shell-rail-dragging::after{opacity:0}",
      ".chat-shell-rail-site .chat-shell-rail-img{pointer-events:none;-webkit-user-drag:none}",
      ".chat-shell-ctx{position:fixed;z-index:1400;min-width:158px;padding:5px;border-radius:11px;border:1px solid var(--cs-border);background:var(--cs-menu-bg);box-shadow:var(--cs-menu-shadow);display:none}",
      ".chat-shell-ctx.chat-shell-ctx-open{display:block}",
      ".chat-shell-ctx-title{padding:3px 9px 6px;font:600 11px/1.2 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}",
      ".chat-shell-ctx-item{display:flex;align-items:center;gap:8px;width:100%;height:28px;padding:0 9px;border:0;border-radius:7px;background:transparent;color:var(--cs-fg);font:500 12px/1 system-ui,'Microsoft YaHei',sans-serif;cursor:pointer;text-align:left}",
      ".chat-shell-ctx-item:hover{background:var(--cs-hover)}",
      ".chat-shell-ctx-item.chat-shell-ctx-danger{color:#e5484d}",
      ".chat-shell-rail-glyph{font:600 13px/1 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);letter-spacing:.02em}",
      ".chat-shell-addpop{position:fixed;left:84px;top:50%;transform:translateY(-50%);z-index:1300;width:250px;padding:9px;border-radius:12px;border:1px solid var(--cs-border);background:var(--cs-menu-bg);box-shadow:var(--cs-menu-shadow);display:none}",
      ".chat-shell-addpop.chat-shell-addpop-open{display:block}",
      ".chat-shell-addpop-title{font:600 12px/1.4 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg);opacity:.8;margin:0 0 7px 2px}",
      ".chat-shell-site-btn{display:flex;align-items:center;gap:4px;height:28px;padding:0 9px;border-radius:999px;border:1px solid var(--cs-glass-border);background:var(--cs-pill);color:var(--cs-fg);cursor:pointer;backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6);box-shadow:0 1px 6px rgba(0,0,0,.16)}",
      ".chat-shell-site-btn:hover{background:var(--cs-hover)}",
      ".chat-shell-logo{position:relative;display:inline-flex;width:16px;height:16px;align-items:center;justify-content:center;font:600 11px/1 system-ui,'Microsoft YaHei',sans-serif;border-radius:5px;overflow:hidden}",
      ".chat-shell-logo-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;box-sizing:border-box}",
      ".chat-shell-logo-letter{font:600 11px/1 system-ui,'Microsoft YaHei',sans-serif;opacity:.9;color:var(--cs-fg)}",
      ".chat-shell-site-btn-empty .chat-shell-logo-letter{opacity:.55}",
      ".chat-shell-caret{font-size:9px;opacity:.6}",
      ".chat-shell-menu{position:absolute;top:34px;right:0;min-width:210px;padding:5px;border-radius:12px;border:1px solid var(--cs-border);background:var(--cs-menu-bg);box-shadow:var(--cs-menu-shadow);display:none;z-index:5}",
      ".chat-shell-menu.chat-shell-menu-open{display:block}",
      ".chat-shell-menu-icon{width:16px;height:16px;flex:none;object-fit:contain;border-radius:3px}",
      ".chat-shell-item-label{flex:1;text-align:left}",
      ".chat-shell-check{opacity:.65;font-size:11px}",      ".chat-shell-item{display:flex;align-items:center;gap:8px;width:100%;padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--cs-fg);font:500 13px/1.3 system-ui,'Microsoft YaHei',sans-serif;text-align:left;cursor:pointer}",
      ".chat-shell-item:hover{background:var(--cs-hover)}",
      ".chat-shell-item.chat-shell-current{background:var(--cs-active)}",
      ".chat-shell-dot{width:6px;height:6px;border-radius:999px;background:currentColor;opacity:.5;flex:none}",
      ".chat-shell-item.chat-shell-current .chat-shell-dot{opacity:1}",
      ".chat-shell-sep{height:1px;margin:5px 6px;background:var(--cs-border)}",
      ".chat-shell-add{display:none;padding:6px 6px 4px;gap:6px;flex-direction:column}",
      ".chat-shell-add.chat-shell-add-open{display:flex}",
      ".chat-shell-input{height:30px;padding:0 9px;border-radius:8px;border:1px solid var(--cs-border);background:transparent;color:var(--cs-fg);font:400 12.5px/1 system-ui,'Microsoft YaHei',sans-serif;outline:none;width:100%;box-sizing:border-box}",
      ".chat-shell-add-actions{display:flex;gap:6px;justify-content:flex-end}",
      ".chat-shell-mini{height:26px;padding:0 10px;border-radius:7px;border:1px solid var(--cs-border);background:transparent;color:var(--cs-fg);font:500 12px/1 system-ui,'Microsoft YaHei',sans-serif;cursor:pointer}",
      ".chat-shell-mini.chat-shell-primary{background:var(--cs-active);border-color:transparent}",
      ".chat-shell-body{position:relative;flex:1;min-height:0;display:flex}",
      ".chat-shell-view{position:absolute;inset:0;display:none}",
      ".chat-shell-view.chat-shell-view-active{display:flex}",
      ".chat-shell-guest{flex:1;min-width:0;min-height:0;width:100%;height:100%;border:0;display:flex;background:var(--cs-bg)}",
      ".chat-shell-status{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font:13px/1.7 system-ui,'Microsoft YaHei',sans-serif;padding:24px;text-align:center;pointer-events:none;color:var(--cs-muted)}",
      ".chat-shell-status-title{font-size:15px;font-weight:600;color:var(--cs-fg)}",
      ".chat-shell-status-detail{opacity:.72;max-width:520px;word-break:break-all}",
      ".chat-shell-retry{display:none;align-items:center;justify-content:center;height:34px;padding:0 20px;margin-top:4px;border-radius:999px;border:1px solid var(--cs-border);background:var(--cs-glass);color:var(--cs-fg);font:500 13px/1 system-ui,'Microsoft YaHei',sans-serif;cursor:pointer}",
      ".chat-shell-retry:hover{background:var(--cs-glass-highlight)}",
      ".chat-shell-empty{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:13px/1.7 system-ui,'Microsoft YaHei',sans-serif;text-align:center;padding:24px}",
      ".chat-shell-empty.chat-shell-empty-open{display:flex}",
      ".chat-shell-empty-title{font:600 26px/1.4 system-ui,'Microsoft YaHei',sans-serif;color:var(--cs-fg)}",
      ".chat-shell-empty-detail{color:var(--cs-muted);max-width:560px}",
      ".chat-shell-chips{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap;justify-content:center}",
      ".chat-shell-chip{height:38px;padding:0 22px;border-radius:999px;border:1px solid var(--cs-border);background:transparent;color:var(--cs-fg);font:500 13.5px/1 system-ui,'Microsoft YaHei',sans-serif;cursor:pointer}",
      ".chat-shell-chip:hover{background:var(--cs-hover)}",
      ".chat-shell-pill{position:fixed;top:5px;left:50%;transform:translateX(-50%);z-index:1200;display:flex;align-items:center;padding:2px;border-radius:999px;border:1px solid var(--cs-glass-border);background:var(--cs-pill);backdrop-filter:blur(22px) saturate(1.7);-webkit-backdrop-filter:blur(22px) saturate(1.7);box-shadow:var(--cs-shadow),inset 0 1px 0 var(--cs-glass-highlight);-webkit-app-region:no-drag;touch-action:none;user-select:none;cursor:default;transition:opacity .18s ease,transform .18s ease,visibility .18s ease}",
      ".chat-shell-pill.chat-shell-pill-hidden{opacity:0;visibility:hidden;pointer-events:none;transform:translateX(-50%) translateY(-7px)}",
      ".chat-shell-thumb{position:absolute;top:2px;bottom:2px;left:2px;width:0;border-radius:999px;background:var(--cs-glass);background-image:linear-gradient(180deg,rgba(255,255,255,.12),rgba(255,255,255,0) 62%);border:1px solid var(--cs-glass-border);backdrop-filter:blur(14px) saturate(1.5);-webkit-backdrop-filter:blur(14px) saturate(1.5);box-shadow:0 1px 6px rgba(0,0,0,.24),inset 0 1px 0 var(--cs-glass-highlight);transition:transform .26s cubic-bezier(.32,.72,0,1);pointer-events:none}",
      ".chat-shell-tab{appearance:none;-webkit-appearance:none;position:relative;z-index:1;border:0;background:transparent;color:var(--cs-fg);font:500 12px/1 system-ui,'Microsoft YaHei',sans-serif;padding:7px 18px;border-radius:999px;cursor:pointer;text-align:center;white-space:nowrap;box-sizing:border-box;transition:opacity .18s ease}",
      ".chat-shell-tab:hover{color:var(--cs-fg)}",
      ".chat-shell-tab.chat-shell-active{color:var(--cs-fg)}",
      ".chat-shell-tab:not(.chat-shell-active){opacity:.55}"
    ].join("");

    // ----------------------------------------------------------------- helpers


    function rgb(value) {
      var match = /rgba?\(([^)]+)\)/.exec(value || "");
      if (!match) return null;
      var parts = match[1].split(",").map(function (part) {
        return parseFloat(part);
      });
      if (parts.length < 3 || parts.some(isNaN)) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }

    /**
     * Read the surface colour the app actually painted, then derive a small
     * palette from its luminance. Guessing a theme token is not reliable across
     * themes and skins.
     */
    function opaqueColour(value) {
      var parsed = rgb(value);
      return parsed !== null && parsed !== undefined && parsed.a > 0 ? parsed : null;
    }

    function luma(colour) {
      return (0.299 * colour.r + 0.587 * colour.g + 0.114 * colour.b) / 255;
    }

    function surface() {
      var probe = opaqueColour(getComputedStyle(document.body).backgroundColor);
      if (probe === null) {
        probe = opaqueColour(getComputedStyle(document.documentElement).backgroundColor);
      }

      var dark;
      var base;
      if (probe !== null) {
        base = probe;
        dark = luma(base) < 0.5;
      } else {
        // Some skins paint through a wrapper and leave <body> transparent. The
        // text colour flips with the theme, so it still tells light from dark.
        var text =
          opaqueColour(getComputedStyle(document.body).color) ||
          opaqueColour(getComputedStyle(document.documentElement).color);
        dark = text !== null && text !== undefined && luma(text) > 0.5;
        base = dark ? { r: 24, g: 24, b: 27, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
      }

      var background = "rgb(" + base.r + "," + base.g + "," + base.b + ")";
      return {
        dark: dark,
        background: background,
        foreground: dark ? "#e9e9ec" : "#1f1f22",
        border: dark ? "rgba(255,255,255,.16)" : "rgba(0,0,0,.14)",
        pill: dark ? "rgba(32,32,36,.52)" : "rgba(15,23,42,.06)",
        hover: dark ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.05)",
        active: dark ? "rgba(255,255,255,.20)" : "rgba(0,0,0,.07)",
        glass: dark ? "rgba(255,255,255,.10)" : "rgba(255,255,255,1)",
        glassBorder: dark ? "rgba(255,255,255,.14)" : "rgba(15,23,42,.10)",
        glassHighlight: dark ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.95)",
        muted: dark ? "rgba(233,233,236,.66)" : "rgba(31,31,34,.62)",
        shadow: dark ? "0 2px 12px rgba(0,0,0,.22)" : "0 2px 12px rgba(15,23,42,.12)",
        menuBackground: dark ? "rgb(37,37,42)" : "rgb(255,255,255)",
        menuShadow: dark ? "0 10px 28px rgba(0,0,0,.28)" : "0 10px 28px rgba(15,23,42,.16)"
      };
    }

    /**
     * Presets this build no longer ships. Old profiles still carry them in
     * `localStorage`, so they are filtered out on read; otherwise they would
     * reappear as "unknown" sites and defeat the removal.
     */
    var LEGACY_REMOVED = ["deepseek", "gemini", "kimi"];

    function readState() {
      var stored;
      try {
        stored = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      } catch (error) {
        stored = null;
      }
      if (!stored || typeof stored !== "object") {
        return { mode: "harness", active: null, sites: PRESET_SITES.slice(), removed: [] };
      }

      // Sites deleted through the right-click menu stay gone across restarts.
      var removed = (Array.isArray(stored.removed) ? stored.removed : []).filter(function (id) {
        return typeof id === "string";
      });
      LEGACY_REMOVED.forEach(function (id) {
        if (removed.indexOf(id) < 0) removed.push(id);
      });

      var sites = [];
      var seen = {};
      function add(site) {
        if (!site || typeof site.id !== "string" || site.id === "") return;
        if (typeof site.url !== "string" || site.url === "") return;
        if (seen[site.id] === true) return;
        if (removed.indexOf(site.id) >= 0) return;
        seen[site.id] = true;
        sites.push({ id: site.id, label: site.label || site.id, url: site.url });
      }

      // Stored order wins: the rail is drag-sortable, so whatever the user
      // arranged last is the source of truth. Presets missing from it (fresh
      // install, or a preset added by an upgrade) are appended at the end.
      (Array.isArray(stored.sites) ? stored.sites : []).forEach(add);
      PRESET_SITES.forEach(add);

      var active =
        typeof stored.active === "string" &&
        sites.some(function (site) {
          return site.id === stored.active;
        })
          ? stored.active
          : null;

      return {
        mode: stored.mode === "chat" ? "chat" : "harness",
        active: active,
        sites: sites,
        removed: removed
      };
    }

    function writeState(state) {
      try {
        localStorage.setItem(
          STORE_KEY,
          JSON.stringify({
            mode: state.mode,
            active: state.active,
            sites: state.sites,
            removed: state.removed || []
          })
        );
      } catch (error) {
        /* storage unavailable: the session keeps its state in memory */
      }
    }

    /**
     * A plain desktop Chrome UA. Electron appends `Electron/…` and the app name
     * to the default UA, and DeepSeek treats those tokens as a polluted client.
     */
    function guestUA() {
      var ua = navigator.userAgent;
      return ua
        .split(" ")
        .filter(function (token) {
          return !/electron|deepseek|dsh-desktop/i.test(token);
        })
        .join(" ");
    }

    function node(tag, className, text) {
      var element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      return element;
    }

    function hostOf(url) {
      var match = /^https?:\/\/([^/]+)/i.exec(url);
      return match ? match[1].replace(/^www\./, "") : url;
    }


    var PRESET_ICONS = {
      doubao: "data:image/png;base64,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",
      chatgpt: "data:image/svg+xml;base64,PHN2ZwogIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIKICB3aWR0aD0iMTgwIgogIGhlaWdodD0iMTgwIgogIHZpZXdCb3g9IjAgMCAxODAgMTgwIgogIGZpbGw9Im5vbmUiCj4KICA8c3R5bGU+CiAgICA6cm9vdCB7CiAgICAgIGZpbGw6ICMwMDA7CiAgICB9CiAgICBAbWVkaWEgKHByZWZlcnMtY29sb3Itc2NoZW1lOiBkYXJrKSB7CiAgICAgIDpyb290IHsKICAgICAgICBmaWxsOiAjZmZmOwogICAgICB9CiAgICB9CiAgPC9zdHlsZT4KICA8cGF0aAogICAgZD0iTTEwMS4yMjggMTY0LjI0N0M5Ni4yNzc2IDE2NC4yNDcgOTEuNTc1MSAxNjMuMzA3IDg3LjEyMDEgMTYxLjQyNkM4Mi42NjUxIDE1OS41NDUgNzguNzA1MSAxNTYuOTIxIDc1LjI0MDEgMTUzLjU1NUM3MS40NzgxIDE1NC44NDIgNjcuNTY3NiAxNTUuNDg2IDYzLjUwODYgMTU1LjQ4NkM1Ni44NzU2IDE1NS40ODYgNTAuNzM3NiAxNTMuODUyIDQ1LjA5NDYgMTUwLjU4NUMzOS40NTE2IDE0Ny4zMTggMzQuODk3NiAxNDIuODYzIDMxLjQzMjYgMTM3LjIyQzI4LjA2NjYgMTMxLjU3NyAyNi4zODM2IDEyNS4yOTEgMjYuMzgzNiAxMTguMzYxQzI2LjM4MzYgMTE1LjQ5IDI2Ljc3OTYgMTEyLjM3MSAyNy41NzE2IDEwOS4wMDVDMjMuNjExNiAxMDUuMzQyIDIwLjU0MjYgMTAxLjEzNSAxOC4zNjQ2IDk2LjM4MjhDMTYuMTg2NiA5MS41MzE4IDE1LjA5NzYgODYuNDgyOCAxNS4wOTc2IDgxLjIzNThDMTUuMDk3NiA3NS44ODk4IDE2LjIzNjEgNzAuNzQxOCAxOC41MTMxIDY1Ljc5MThDMjAuNzkwMSA2MC44NDE4IDIzLjk1ODEgNTYuNTg0OCAyOC4wMTcxIDUzLjAyMDhDMzIuMTc1MSA0OS4zNTc4IDM2Ljk3NjYgNDYuODMzMyA0Mi40MjE2IDQ1LjQ0NzNDNDMuNTEwNiAzOS44MDQzIDQ1Ljc4NzYgMzQuNzU1MyA0OS4yNTI2IDMwLjMwMDNDNTIuODE2NiAyNS43NDYzIDU3LjE3MjYgMjIuMTgyMyA2Mi4zMjA2IDE5LjYwODNDNjcuNDY4NiAxNy4wMzQzIDcyLjk2MzEgMTUuNzQ3MyA3OC44MDQxIDE1Ljc0NzNDODMuNzU0MSAxNS43NDczIDg4LjQ1NjYgMTYuNjg3OCA5Mi45MTE2IDE4LjU2ODhDOTcuMzY2NiAyMC40NDk4IDEwMS4zMjcgMjMuMDczMyAxMDQuNzkyIDI2LjQzOTNDMTA4LjU1NCAyNS4xNTIzIDExMi40NjQgMjQuNTA4OCAxMTYuNTIzIDI0LjUwODhDMTIzLjE1NiAyNC41MDg4IDEyOS4yOTQgMjYuMTQyMyAxMzQuOTM3IDI5LjQwOTNDMTQwLjU4IDMyLjY3NjMgMTQ1LjA4NSAzNy4xMzEzIDE0OC40NTEgNDIuNzc0M0MxNTEuOTE2IDQ4LjQxNzMgMTUzLjY0OCA1NC43MDM4IDE1My42NDggNjEuNjMzOEMxNTMuNjQ4IDY0LjUwNDggMTUzLjI1MiA2Ny42MjMzIDE1Mi40NiA3MC45ODkzQzE1Ni40MiA3NC42NTIzIDE1OS40ODkgNzguOTA5MyAxNjEuNjY3IDgzLjc2MDNDMTYzLjg0NSA4OC41MTIzIDE2NC45MzQgOTMuNTExOCAxNjQuOTM0IDk4Ljc1ODhDMTY0LjkzNCAxMDQuMTA1IDE2My43OTYgMTA5LjI1MyAxNjEuNTE5IDExNC4yMDNDMTU5LjI0MiAxMTkuMTUzIDE1Ni4wMjQgMTIzLjQ1OSAxNTEuODY2IDEyNy4xMjJDMTQ3LjgwNyAxMzAuNjg2IDE0My4wNTUgMTMzLjE2MSAxMzcuNjEgMTM0LjU0N0MxMzYuNTIxIDE0MC4xOSAxMzQuMTk1IDE0NS4yMzkgMTMwLjYzMSAxNDkuNjk0QzEyNy4xNjYgMTU0LjI0OCAxMjIuODU5IDE1Ny44MTIgMTE3LjcxMSAxNjAuMzg2QzExMi41NjMgMTYyLjk2IDEwNy4wNjkgMTY0LjI0NyAxMDEuMjI4IDE2NC4yNDdaTTY0LjU0ODEgMTQ1LjY4NUM2OS40OTgxIDE0NS42ODUgNzMuODA0NiAxNDQuNjQ1IDc3LjQ2NzYgMTQyLjU2NkwxMDUuMzg2IDEyNi41MjhDMTA2LjM3NiAxMjUuODM1IDEwNi44NzEgMTI0Ljg5NSAxMDYuODcxIDEyMy43MDdWMTEwLjkzNkw3MC45MzM2IDEzMS41NzdDNjguNzU1NiAxMzIuODY0IDY2LjU3NzYgMTMyLjg2NCA2NC4zOTk2IDEzMS41NzdMMzYuMzMzMSAxMTUuMzkxQzM2LjMzMzEgMTE1LjY4OCAzNi4yODM2IDExNi4wMzQgMzYuMTg0NiAxMTYuNDNDMzYuMTg0NiAxMTYuODI2IDM2LjE4NDYgMTE3LjQyIDM2LjE4NDYgMTE4LjIxMkMzNi4xODQ2IDEyMy4yNjEgMzcuMzcyNiAxMjcuOTE0IDM5Ljc0ODYgMTMyLjE3MUM0Mi4yMjM2IDEzNi4zMjkgNDUuNjM5MSAxMzkuNTk2IDQ5Ljk5NTEgMTQxLjk3MkM1NC4zNTExIDE0NC40NDcgNTkuMjAyMSAxNDUuNjg1IDY0LjU0ODEgMTQ1LjY4NVpNNjYuMDMzMSAxMjEuNDc5QzY2LjYyNzEgMTIxLjc3NiA2Ny4xNzE2IDEyMS45MjUgNjcuNjY2NiAxMjEuOTI1QzY4LjE2MTYgMTIxLjkyNSA2OC42NTY2IDEyMS43NzYgNjkuMTUxNiAxMjEuNDc5TDgwLjI4OTEgMTE1LjA5NEw0NC41MDA2IDk0LjMwMzhDNDIuMzIyNiA5My4wMTY4IDQxLjIzMzYgOTEuMDg2MyA0MS4yMzM2IDg4LjUxMjNWNTYuMjg3OEMzNi4yODM2IDU4LjQ2NTggMzIuMzIzNiA2MS44MzE4IDI5LjM1MzYgNjYuMzg1OEMyNi4zODM2IDcwLjg0MDggMjQuODk4NiA3NS43OTA4IDI0Ljg5ODYgODEuMjM1OEMyNC44OTg2IDg2LjA4NjggMjYuMTM2MSA5MC43Mzk4IDI4LjYxMTEgOTUuMTk0OEMzMS4wODYxIDk5LjY0OTggMzQuMzAzNiAxMDMuMDE2IDM4LjI2MzYgMTA1LjI5M0w2Ni4wMzMxIDEyMS40NzlaTTEwMS4yMjggMTU0LjQ0NkMxMDYuNDc1IDE1NC40NDYgMTExLjIyNyAxNTMuMjU4IDExNS40ODQgMTUwLjg4MkMxMTkuNzQxIDE0OC41MDYgMTIzLjEwNyAxNDUuMjM5IDEyNS41ODIgMTQxLjA4MUMxMjguMDU3IDEzNi45MjMgMTI5LjI5NCAxMzIuMjcgMTI5LjI5NCAxMjcuMTIyVjk1LjA0NjNDMTI5LjI5NCA5My44NTgzIDEyOC43OTkgOTIuOTY3MyAxMjcuODA5IDkyLjM3MzNMMTE2LjUyMyA4NS44MzkzVjEyNy4yNzFDMTE2LjUyMyAxMjkuODQ1IDExNS40MzQgMTMxLjc3NSAxMTMuMjU2IDEzMy4wNjJMODUuMTg5NiAxNDkuMjQ5QzkwLjA0MDYgMTUyLjcxNCA5NS4zODY2IDE1NC40NDYgMTAxLjIyOCAxNTQuNDQ2Wk0xMDYuODcxIDEwMC4wOTVWNzkuODk5M0w5MC4wOSA3MC4zOTUzTDczLjE2MTEgNzkuODk5M1YxMDAuMDk1TDkwLjA5IDEwOS41OTlMMTA2Ljg3MSAxMDAuMDk1Wk02My41MDg2IDUyLjcyMzhDNjMuNTA4NiA1MC4xNDk4IDY0LjU5NzYgNDguMjE5MyA2Ni43NzU2IDQ2LjkzMjNMOTQuODQyMSAzMC43NDU4Qzg5Ljk5MTEgMjcuMjgwOCA4NC42NDUxIDI1LjU0ODMgNzguODA0MSAyNS41NDgzQzczLjU1NzEgMjUuNTQ4MyA2OC44MDUxIDI2LjczNjMgNjQuNTQ4MSAyOS4xMTIzQzYwLjI5MTEgMzEuNDg4MyA1Ni45MjUxIDM0Ljc1NTMgNTQuNDUwMSAzOC45MTMzQzUyLjA3NDEgNDMuMDcxMyA1MC44ODYxIDQ3LjcyNDMgNTAuODg2MSA1Mi44NzIzVjg0Ljc5OThDNTAuODg2MSA4NS45ODc4IDUxLjM4MTEgODYuOTI4MyA1Mi4zNzExIDg3LjYyMTNMNjMuNTA4NiA5NC4xNTUzVjUyLjcyMzhaTTEzOC45NDcgMTIzLjcwN0MxNDMuODk3IDEyMS41MjkgMTQ3LjgwNyAxMTguMTYzIDE1MC42NzggMTEzLjYwOUMxNTMuNjQ4IDEwOS4wNTUgMTU1LjEzMyAxMDQuMTA1IDE1NS4xMzMgOTguNzU4OEMxNTUuMTMzIDkzLjkwNzggMTUzLjg5NiA4OS4yNTQ4IDE1MS40MjEgODQuNzk5OEMxNDguOTQ2IDgwLjM0NDggMTQ1LjcyOCA3Ni45Nzg4IDE0MS43NjggNzQuNzAxOEwxMTMuOTk5IDU4LjY2MzhDMTEzLjQwNSA1OC4yNjc4IDExMi44NiA1OC4xMTkzIDExMi4zNjUgNTguMjE4M0MxMTEuODcgNTguMjE4MyAxMTEuMzc1IDU4LjM2NjggMTEwLjg4IDU4LjY2MzhMOTkuNzQyNiA2NC45MDA4TDEzNS42OCA4NS44MzkzQzEzNi43NjkgODYuNDMzMyAxMzcuNTYxIDg3LjIyNTMgMTM4LjA1NiA4OC4yMTUzQzEzOC42NSA4OS4xMDYzIDEzOC45NDcgOTAuMTk1MyAxMzguOTQ3IDkxLjQ4MjNWMTIzLjcwN1pNMTA5LjA5OCA0OC4yNjg4QzExMS4yNzYgNDYuODgyOCAxMTMuNDU0IDQ2Ljg4MjggMTE1LjYzMiA0OC4yNjg4TDE0My44NDcgNjQuNzUyM0MxNDMuODQ3IDY0LjA1OTMgMTQzLjg0NyA2My4xNjgzIDE0My44NDcgNjIuMDc5M0MxNDMuODQ3IDU3LjMyNzMgMTQyLjY1OSA1Mi44MjI4IDE0MC4yODMgNDguNTY1OEMxMzguMDA2IDQ0LjIwOTggMTM0LjY5IDQwLjc0NDggMTMwLjMzNCAzOC4xNzA4QzEyNi4wNzcgMzUuNTk2OCAxMjEuMTI3IDM0LjMwOTggMTE1LjQ4NCAzNC4zMDk4QzExMC41MzQgMzQuMzA5OCAxMDYuMjI3IDM1LjM0OTMgMTAyLjU2NCAzNy40MjgzTDc0LjY0NjEgNTMuNDY2M0M3My42NTYxIDU0LjE1OTMgNzMuMTYxMSA1NS4wOTk4IDczLjE2MTEgNTYuMjg3OFY2OS4wNTg4TDEwOS4wOTggNDguMjY4OFoiCiAgLz4KPC9zdmc+Cg==",
      yuanbao: "data:image/png;base64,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"
    };

    function normalizeUrl(raw) {
      var value = String(raw || "").trim();
      if (!value) return null;
      if (!/^https?:\/\//i.test(value)) value = "https://" + value;
      try {
        var parsed = new URL(value);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
        return parsed.toString();
      } catch (error) {
        return null;
      }
    }

    // ------------------------------------------------------------------- mount

    /**
     * Mount the switch, the site picker and one lazily created guest per site.
     * Returns a disposer so a disabled plugin leaves no DOM and no browser lease.
     */
    function mount() {
      var product = window.dshDesktop;
      var bridge =
        product !== undefined && product.protocolVersion === 1 ? product.browser : undefined;
      if (bridge === undefined) {
        return function () {};
      }

      var theme = surface();
      var state = readState();
      // Normalise what we just read (dropped presets filtered, a stale active
      // site cleared) so the stored copy cannot keep pointing at a gone site.
      writeState(state);

      var style = document.createElement("style");
      style.id = CSS_ID;
      style.textContent = CSS;
      document.head.append(style);

      var root = document.documentElement;
      var applying = false;
      var applied = null;

      /** Push a palette into the CSS variables every panel rule reads. */
      function applyTheme(next) {
        if (applied !== null && applied.background === next.background && applied.dark === next.dark) {
          return;
        }
        applied = next;
        applying = true;
        theme = next;
        root.style.setProperty("--cs-bg", next.background);
        root.style.setProperty("--cs-fg", next.foreground);
        root.style.setProperty("--cs-border", next.border);
        root.style.setProperty("--cs-pill", next.pill);
        root.style.setProperty("--cs-hover", next.hover);
        root.style.setProperty("--cs-active", next.active);
        root.style.setProperty("--cs-muted", next.muted);
        root.style.setProperty("--cs-glass", next.glass);
        root.style.setProperty("--cs-glass-border", next.glassBorder);
        root.style.setProperty("--cs-glass-highlight", next.glassHighlight);
        root.style.setProperty("--cs-shadow", next.shadow);
        root.style.setProperty("--cs-menu-shadow", next.menuShadow);
        root.style.setProperty("--cs-menu-bg", next.menuBackground);
        applying = false;
      }

      applyTheme(theme);

      // Clear leftovers from a previous instance that was torn down without cleanup.
      document
        .querySelectorAll(".chat-shell-panel,.chat-shell-rail,.chat-shell-pill,.chat-shell-addpop,.chat-shell-ctx")
        .forEach(function (element) {
          element.remove();
        });
      document.querySelectorAll("style#" + CSS_ID).forEach(function (element) {
        if (element !== style) element.remove();
      });

      var panel = node("div", "chat-shell-panel");

      // Left icon rail: one brand button per site, plus a "+" that opens the
      // add-a-site popover. Replaces the old title-bar pill + dropdown.
      var rail = node("div", "chat-shell-rail");
      // Top of the rail: the way back to Harness. The title-bar switch hides
      // itself in Chat mode, so this button is the only exit from the panel.
      var goHarness = node("button", "chat-shell-rail-btn chat-shell-rail-go");
      goHarness.type = "button";
      goHarness.title = "Harness";
      goHarness.setAttribute("data-label", "Harness");
      goHarness.append(node("span", "chat-shell-rail-glyph", "H"));
      var railHeadSep = node("div", "chat-shell-rail-sep");
      var railSites = node("div");
      railSites.style.display = "flex";
      railSites.style.flexDirection = "column";
      railSites.style.alignItems = "center";
      railSites.style.gap = "5px";
      var railSep = node("div", "chat-shell-rail-sep");
      var addToggle = node("button", "chat-shell-rail-btn chat-shell-rail-add");
      addToggle.type = "button";
      addToggle.title = "添加 AI 网页";
      addToggle.append(node("span", "chat-shell-rail-plus", "＋"));

      var addPop = node("div", "chat-shell-addpop");
      var addForm = node("div", "chat-shell-add");
      addForm.classList.add("chat-shell-add-open");
      var addInput = node("input", "chat-shell-input");
      addInput.type = "text";
      addInput.placeholder = "粘贴网址，例如 https://kimi.com";
      var addActions = node("div", "chat-shell-add-actions");
      var addCancel = node("button", "chat-shell-mini", "取消");
      addCancel.type = "button";
      var addConfirm = node("button", "chat-shell-mini chat-shell-primary", "添加");
      addConfirm.type = "button";
      addActions.append(addCancel, addConfirm);
      addForm.append(addInput, addActions);
      addPop.append(node("div", "chat-shell-addpop-title", "添加 AI 网页"), addForm);

      rail.append(goHarness, railHeadSep, railSites, railSep, addToggle);

      // Right-click menu for a rail icon: remove that site from the rail.
      var ctxMenu = node("div", "chat-shell-ctx");
      var ctxTitle = node("div", "chat-shell-ctx-title");
      var ctxDelete = node("button", "chat-shell-ctx-item chat-shell-ctx-danger", "删除");
      ctxDelete.type = "button";
      ctxMenu.append(ctxTitle, ctxDelete);
      var ctxTarget = null;

      var body = node("div", "chat-shell-body");
      var empty = node("div", "chat-shell-empty");
      var emptyTitle = node("div", "chat-shell-empty-title", "选择一个网站，开始聊天");
      var emptyDetail = node(
        "div",
        "chat-shell-empty-detail",
        "从左侧图标栏选择 AI 网页。各平台分别登录，切换后保留已打开页面。"
      );
      var chips = node("div", "chat-shell-chips");
      empty.append(emptyTitle, emptyDetail, chips);
      body.append(empty);
      panel.append(body);

      var pill = node("div", "chat-shell-pill");
      var thumb = node("div", "chat-shell-thumb");
      var tabChat = node("button", "chat-shell-tab", "Chat");
      tabChat.type = "button";
      var tabHarness = node("button", "chat-shell-tab", "Harness");
      tabHarness.type = "button";
      pill.append(thumb, tabChat, tabHarness);

      var views = {}; // site id -> { view, status, statusTitle, statusDetail, record }
      var disposed = false;

      // ------------------------------------------------------------- per site

      function viewFor(site) {
        var existing = views[site.id];
        if (existing !== undefined) return existing;

        var view = node("div", "chat-shell-view");
        var status = node("div", "chat-shell-status");
        var statusTitle = node("div", "chat-shell-status-title", "正在连接 AI 网页…");
        var statusDetail = node("div", "chat-shell-status-detail", site.url);
        var retry = node("button", "chat-shell-retry", "重新加载");
        retry.type = "button";
        status.append(statusTitle, statusDetail, retry);
        view.append(status);
        body.append(view);

        var entry = {
          site: site,
          view: view,
          status: status,
          statusTitle: statusTitle,
          statusDetail: statusDetail,
          retry: retry,
          watchdog: undefined,
          record: undefined
        };
        views[site.id] = entry;
        retry.addEventListener("click", function () {
          restart(entry);
        });
        return entry;
      }

      function showStatus(entry, title, detail, offerRetry) {
        entry.statusTitle.textContent = title;
        entry.statusDetail.textContent = detail || "";
        entry.retry.style.display = offerRetry ? "inline-flex" : "none";
        entry.status.style.display = "flex";
        entry.status.style.pointerEvents = offerRetry ? "auto" : "none";
      }

      function hideStatus(entry) {
        entry.status.style.display = "none";
        entry.status.style.pointerEvents = "none";
        window.clearTimeout(entry.watchdog);
        entry.watchdog = undefined;
        entry.tries = 0;
      }

      /**
       * A site can stall on a cold start or a flaky network. Rebuild it silently
       * first — that recovers the boot case where the guest never attaches — and
       * only offer a manual button once the automatic attempts are used up.
       */
      function armWatchdog(entry) {
        window.clearTimeout(entry.watchdog);
        entry.watchdog = window.setTimeout(function () {
          if (disposed) return;
          if ((entry.tries || 0) < 2) {
            entry.tries = (entry.tries || 0) + 1;
            rebuild(entry, false);
            return;
          }
          showStatus(entry, "网页加载较慢…", "网络可能不稳定，点下面按钮重新加载", true);
        }, 15000);
      }

      function fail(entry, error) {
        var text = typeof error === "string" ? error : (error && error.message) || String(error);
        window.clearTimeout(entry.watchdog);
        entry.watchdog = undefined;
        showStatus(entry, "AI 网页没有加载成功", text, true);
      }

      /**
       * Throw a site's guest away and build it again. Without `hard` the same
       * partition is reused, so the site stays signed in; a hard rebuild moves
       * to a fresh session key, which is the last resort for a stuck lease.
       */
      function rebuild(entry, hard) {
        var record = entry.record;
        entry.record = undefined;
        window.clearTimeout(entry.watchdog);
        entry.watchdog = undefined;
        if (record !== undefined) {
          if (record.element !== undefined) record.element.remove();
          if (record.lease !== undefined) bridge.release(record.lease).catch(function () {});
        }
        if (hard) entry.attempt = (entry.attempt || 0) + 1;
        createGuest(entry);
      }


      function createGuest(entry) {
        if (entry.record !== undefined || disposed) return;
        var site = entry.site;
        var record = { element: undefined, lease: undefined, pending: site.url, ready: false };
        entry.record = record;
        showStatus(entry, "正在连接 AI 网页…", site.url);
        armWatchdog(entry);

        // A lease left behind by an earlier mount blocks the same workspace key,
        // so a hard retry asks for a brand new session instead of waiting forever.
        var key = "chat-shell:" + site.id + (entry.attempt ? ":" + entry.attempt : "");
        Promise.resolve(bridge.acquire(key)).then(
          function (reservation) {
            if (disposed || entry.record !== record) {
              bridge.release(reservation.lease).catch(function () {});
              return;
            }
            record.lease = reservation.lease;
            var element = document.createElement("webview");
            element.className = "chat-shell-guest";
            element.setAttribute("name", reservation.lease);
            element.setAttribute("partition", reservation.partition);
            element.setAttribute("allowpopups", "");
            element.setAttribute("useragent", guestUA());
            element.setAttribute("src", "about:blank#" + reservation.lease);
            record.element = element;

            element.addEventListener("dom-ready", function () {
              record.ready = true;
              var pending = record.pending;
              record.pending = undefined;
              if (pending === undefined) return;
              armWatchdog(entry);
              element.loadURL(pending).catch(function (error) {
                if (error && error.code === "ERR_ABORTED") return;
                fail(entry, error);
              });
            });

            element.addEventListener("did-finish-load", function () {
              hideStatus(entry);
            });

            element.addEventListener("did-fail-load", function (event) {
              if (event.errorCode === -3) return;
              fail(entry, "(" + event.errorCode + ") " + (event.errorDescription || ""));
            });

            element.addEventListener("render-process-gone", function (event) {
              fail(entry, "网页进程已退出：" + (event.reason || "unknown"));
              if (entry.record === record) entry.record = undefined;
            });

            element.addEventListener("destroyed", function () {
              if (entry.record === record) entry.record = undefined;
            });

            entry.view.append(element);
            // A guest inserted while its container had no layout box can stay
            // detached forever: no dom-ready, no load, just a spinner. Two
            // nudges cover the boot case, where the app is still laying out.
            window.setTimeout(function () {
              if (disposed || entry.record !== record || record.ready) return;
              nudge(entry, record);
            }, 900);
            window.setTimeout(function () {
              if (disposed || entry.record !== record || record.ready) return;
              nudge(entry, record);
            }, 2600);
          },
          function (error) {
            fail(entry, error);
          }
        );
      }

      /**
       * Force the guest's container to be re-laid out. Re-inserting the element
       * would destroy the guest (the lease cannot be attached twice), so only
       * the container's box is toggled while the element stays in place.
       */
      function nudge(entry, record) {
        if (record.element === undefined) return;
        var view = entry.view;
        var previous = view.style.display;
        view.style.display = "none";
        void view.offsetHeight;
        view.style.display = previous;
      }

      /** Manual retry from the status overlay, and the target of the watchdog. */
      function restart(entry) {
        var record = entry.record;
        if (record !== undefined && record.ready && record.element !== undefined) {
          // The guest is alive, only the page is stuck: reload it in place so the
          // signed-in session survives.
          hideStatus(entry);
          armWatchdog(entry);
          record.element.reload();
          return;
        }
        var tries = (entry.tries || 0) + 1;
        entry.tries = tries;
        hideStatus(entry);
        rebuild(entry, tries > 2);
      }

      function destroyGuests() {
        Object.keys(views).forEach(function (id) {
          var entry = views[id];
          window.clearTimeout(entry.watchdog);
          entry.watchdog = undefined;
          var record = entry.record;
          entry.record = undefined;
          if (record === undefined) return;
          if (record.element !== undefined) record.element.remove();
          if (record.lease !== undefined) bridge.release(record.lease).catch(function () {});
        });
      }

      // ------------------------------------------------------------------- ui

      /** Brand artwork for a site, inline; falls back to its initial. */
      function railIcon(site) {
        var source = PRESET_ICONS[site.id];
        if (!source) {
          return node("span", "chat-shell-rail-letter", site.label.slice(0, 1).toUpperCase());
        }
        var image = document.createElement("img");
        image.className = "chat-shell-rail-img";
        image.alt = "";
        image.src = source;
        return image;
      }

      /** Rebuild the left rail from state, and refresh the empty-state chips. */
      function renderRail() {
        railSites.textContent = "";
        state.sites.forEach(function (site) {
          var item = node("button", "chat-shell-rail-btn chat-shell-rail-site");
          item.type = "button";
          item.title = site.label + "（拖动可排序，右键可删除）";
          item.setAttribute("data-label", site.label);
          item.setAttribute("data-site", site.id);
          if (site.id === state.active) item.classList.add("chat-shell-rail-current");
          item.append(railIcon(site));
          item.addEventListener("click", function () {
            if (Date.now() < railClickGuard) return;
            activate(site.id);
          });
          item.addEventListener("pointerdown", function (event) {
            beginRailDrag(event, item);
          });
          item.addEventListener("contextmenu", function (event) {
            event.preventDefault();
            event.stopPropagation();
            openContextMenu(event.clientX, event.clientY, site);
          });
          railSites.append(item);
        });

        chips.textContent = "";
        state.sites.forEach(function (site) {
          var chip = node("button", "chat-shell-chip", site.label);
          chip.type = "button";
          chip.addEventListener("click", function () {
            activate(site.id);
          });
          chips.append(chip);
        });
      }

      // ---------------------------------------------------- rail drag / delete

      /**
       * Reordering is done by moving the node itself while the pointer travels,
       * so the rail always shows the arrangement that will be committed. State
       * is only written once, on pointerup.
       */
      var railDrag = null;
      var railClickGuard = 0;

      function beginRailDrag(event, item) {
        if (event.button !== undefined && event.button !== 0) return;
        closeContextMenu();
        railDrag = { item: item, startY: event.clientY, moved: false };
      }

      function moveRailDrag(event) {
        if (railDrag === null) return;
        if (railDrag.moved === false) {
          if (Math.abs(event.clientY - railDrag.startY) < 4) return;
          railDrag.moved = true;
          railDrag.item.classList.add("chat-shell-rail-dragging");
        }
        var siblings = Array.prototype.filter.call(railSites.children, function (element) {
          return element !== railDrag.item;
        });
        var before = null;
        for (var i = 0; i < siblings.length; i += 1) {
          var rect = siblings[i].getBoundingClientRect();
          if (event.clientY < rect.top + rect.height / 2) {
            before = siblings[i];
            break;
          }
        }
        if (before !== null) {
          if (railDrag.item.nextElementSibling !== before) {
            railSites.insertBefore(railDrag.item, before);
          }
        } else if (railSites.lastElementChild !== railDrag.item) {
          railSites.appendChild(railDrag.item);
        }
      }

      function endRailDrag() {
        if (railDrag === null) return;
        var dragged = railDrag;
        railDrag = null;
        dragged.item.classList.remove("chat-shell-rail-dragging");
        // A drag must not also count as a site switch.
        if (dragged.moved === false) return;
        railClickGuard = Date.now() + 260;
        commitRailOrder();
      }

      function commitRailOrder() {
        var ordered = [];
        Array.prototype.forEach.call(railSites.children, function (element) {
          var id = element.getAttribute("data-site");
          var site = state.sites.filter(function (entry) {
            return entry.id === id;
          })[0];
          if (site !== undefined) ordered.push(site);
        });
        // A mismatch means the DOM was rebuilt mid-drag; keep the old order.
        if (ordered.length !== state.sites.length) return;
        var changed = ordered.some(function (site, index) {
          return site !== state.sites[index];
        });
        if (!changed) return;
        state.sites = ordered;
        writeState(state);
        renderRail();
      }

      function openContextMenu(clientX, clientY, site) {
        ctxTarget = site;
        ctxTitle.textContent = site.label;
        ctxMenu.classList.add("chat-shell-ctx-open");
        var width = ctxMenu.offsetWidth || 168;
        var height = ctxMenu.offsetHeight || 78;
        var left = Math.min(clientX, window.innerWidth - width - 8);
        var top = Math.min(clientY, window.innerHeight - height - 8);
        ctxMenu.style.left = Math.max(8, left) + "px";
        ctxMenu.style.top = Math.max(8, top) + "px";
      }

      function closeContextMenu() {
        if (!ctxMenu.classList.contains("chat-shell-ctx-open")) return;
        ctxMenu.classList.remove("chat-shell-ctx-open");
        ctxTarget = null;
      }

      function removeSite(id) {
        var site = state.sites.filter(function (entry) {
          return entry.id === id;
        })[0];
        if (site === undefined) return;
        state.sites = state.sites.filter(function (entry) {
          return entry.id !== id;
        });
        if (!Array.isArray(state.removed)) state.removed = [];
        // Remember it so a preset cannot come back on the next launch.
        if (state.removed.indexOf(id) < 0) state.removed.push(id);
        if (state.active === id) state.active = null;
        writeState(state);
        destroyGuest(id);
        renderRail();
        paintSites();
      }

      /** Tear down one site's guest without touching the others. */
      function destroyGuest(id) {
        var entry = views[id];
        if (entry === undefined) return;
        delete views[id];
        window.clearTimeout(entry.watchdog);
        entry.watchdog = undefined;
        var record = entry.record;
        entry.record = undefined;
        if (record !== undefined) {
          if (record.element !== undefined) record.element.remove();
          if (record.lease !== undefined) bridge.release(record.lease).catch(function () {});
        }
        if (entry.view !== undefined) entry.view.remove();
      }

      /** The rail carries the highlight itself; kept for call-site symmetry. */
      function paintPicker() {}

      function paintSites() {
        var anyActive = false;
        Object.keys(views).forEach(function (id) {
          var entry = views[id];
          var active = id === state.active;
          entry.view.classList.toggle("chat-shell-view-active", active);
          if (active) anyActive = true;
        });
        if (state.active !== null && views[state.active] === undefined) {
          var site = state.sites.filter(function (entry) {
            return entry.id === state.active;
          })[0];
          if (site !== undefined) {
            viewFor(site);
            paintSites();
            return;
          }
        }
        empty.classList.toggle("chat-shell-empty-open", !anyActive);
      }

      function activate(id) {
        var site = state.sites.filter(function (entry) {
          return entry.id === id;
        })[0];
        if (site === undefined) return;
        state.active = id;
        state.mode = "chat";
        writeState(state);
        paintPicker();
        paintSites();
        paintMode();
        renderRail();
        createGuest(views[id]);
      }

      function paintMode() {
        var chat = state.mode === "chat";
        panel.classList.toggle("chat-shell-open", chat);
        pill.classList.toggle("chat-shell-pill-harness", !chat);
        // Chat mode owns the window: the title-bar switch steps aside and the
        // rail (with its Harness button) becomes the only chrome.
        pill.classList.toggle("chat-shell-pill-hidden", chat);
        rail.classList.toggle("chat-shell-rail-hidden", !chat);
        if (!chat) closeAddPop();
        tabChat.classList.toggle("chat-shell-active", chat);
        tabHarness.classList.toggle("chat-shell-active", !chat);
        layoutTitlebar();
        paintThumb();
        // Showing the panel re-lays out the guest container. A guest that was
        // built while it had no box only attaches at that point, so give it the
        // same push a site switch used to provide by hand.
        if (chat && state.active !== null) {
          var entry = views[state.active];
          if (entry !== undefined && entry.record !== undefined && !entry.record.ready) {
            window.setTimeout(function () {
              if (disposed || entry.record === undefined || entry.record.ready) return;
              nudge(entry, entry.record);
            }, 120);
          }
        }
      }

      /** Both tabs share one width so the switch reads as a symmetric pair. */
      function layoutTabs() {
        tabChat.style.width = "";
        tabHarness.style.width = "";
        var width = Math.ceil(
          Math.max(tabChat.getBoundingClientRect().width, tabHarness.getBoundingClientRect().width)
        );
        if (width === 0) return;
        var value = width + "px";
        tabChat.style.width = value;
        tabHarness.style.width = value;
      }

      /** The thumb mirrors the active tab exactly, so it can never overlap it. */
      function paintThumb() {
        var target = state.mode === "harness" ? tabHarness : tabChat;
        if (target.offsetWidth === 0) return;
        thumb.style.width = target.offsetWidth + "px";
        thumb.style.transform = "translateX(" + (target.offsetLeft - 2) + "px)";
      }

      function layoutTitlebar() {
        // Equal tabs first: their width decides where the switch starts.
        layoutTabs();
      }

      function setMode(next) {
        if (state.mode === next) return;
        state.mode = next;
        writeState(state);

        paintMode();
        // Returning to Chat must also revive the site that is already selected:
        // the panel may have been mounted straight into Harness mode.
        if (next === "chat" && state.active !== null) {
          var entry = views[state.active];
          if (entry === undefined) {
            var site = state.sites.filter(function (candidate) {
              return candidate.id === state.active;
            })[0];
            if (site !== undefined) entry = viewFor(site);
          }
          if (entry !== undefined) {
            paintSites();
            createGuest(entry);
          }
        }
      }

      function openAddPop() {
        addPop.classList.add("chat-shell-addpop-open");
        addForm.classList.add("chat-shell-add-open");
        addInput.focus();
      }

      function closeAddPop() {
        addPop.classList.remove("chat-shell-addpop-open");
        addInput.value = "";
      }

      // --------------------------------------------------------------- events

      var suppressClickUntil = 0;
      var drag = { active: false, moved: false, startX: 0, startOffset: 0, travel: 0, offset: 0 };

      function thumbTravel() {
        return Math.max(0, tabHarness.offsetLeft - tabChat.offsetLeft);
      }

      tabChat.addEventListener("click", function () {
        if (Date.now() < suppressClickUntil) return;
        setMode("chat");
      });
      tabHarness.addEventListener("click", function () {
        if (Date.now() < suppressClickUntil) return;
        setMode("harness");
      });

      pill.addEventListener("pointerdown", function (event) {
        if (event.button !== 0) return;
        drag.active = true;
        drag.moved = false;
        drag.pointerId = event.pointerId;
        drag.startX = event.clientX;
        drag.travel = thumbTravel();
        drag.startOffset = state.mode === "harness" ? drag.travel : 0;
        drag.offset = drag.startOffset;
      });

      pill.addEventListener("pointermove", function (event) {
        if (!drag.active) return;
        var delta = event.clientX - drag.startX;
        // Capture only once the gesture is clearly a drag, so plain clicks
        // still reach the tab buttons underneath.
        if (!drag.moved && Math.abs(delta) > 4) {
          drag.moved = true;
          thumb.style.transition = "none";
          try {
            pill.setPointerCapture(drag.pointerId);
          } catch (error) {
            /* capture is best effort */
          }
        }
        if (!drag.moved) return;
        drag.offset = Math.min(Math.max(drag.startOffset + delta, 0), drag.travel);
        thumb.style.transform = "translateX(" + drag.offset + "px)";
      });

      function endDrag() {
        if (!drag.active) return;
        drag.active = false;
        thumb.style.transition = "";
        thumb.style.transform = "";
        if (!drag.moved) {
          paintThumb();
          return;
        }
        suppressClickUntil = Date.now() + 260;
        var next = drag.offset > drag.travel / 2 ? "harness" : "chat";
        setMode(next);
        paintThumb();
        if (next === "chat" && state.active !== null) {
          var entry = views[state.active];
          if (entry !== undefined) createGuest(entry);
        }
      }

      window.addEventListener("pointerup", endDrag, true);
      window.addEventListener("pointercancel", endDrag, true);
      pill.addEventListener("pointerup", endDrag);
      pill.addEventListener("pointercancel", endDrag);
      pill.addEventListener("lostpointercapture", endDrag);

      window.addEventListener("pointermove", moveRailDrag, true);
      window.addEventListener("pointerup", endRailDrag, true);
      window.addEventListener("pointercancel", endRailDrag, true);
      // Losing focus mid-drag would otherwise leave a stuck drag state.
      window.addEventListener("blur", endRailDrag);

      ctxDelete.addEventListener("click", function (event) {
        event.stopPropagation();
        var target = ctxTarget;
        closeContextMenu();
        if (target !== null) removeSite(target.id);
      });

      goHarness.addEventListener("click", function (event) {
        event.stopPropagation();
        closeAddPop();
        setMode("harness");
      });

      addToggle.addEventListener("click", function (event) {
        event.stopPropagation();
        closeContextMenu();
        if (addPop.classList.contains("chat-shell-addpop-open")) closeAddPop();
        else openAddPop();
      });

      addCancel.addEventListener("click", function () {
        closeAddPop();
      });

      addConfirm.addEventListener("click", function () {
        var url = normalizeUrl(addInput.value);
        if (url === null) {
          addInput.focus();
          return;
        }
        var id = "site-" + Date.now().toString(36);
        state.sites.push({ id: id, label: hostOf(url), url: url });
        writeState(state);
        renderRail();
        closeAddPop();
        activate(id);
      });

      addInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") addConfirm.click();
        if (event.key === "Escape") addCancel.click();
      });

      function onDocumentClick(event) {
        if (ctxMenu.contains(event.target)) return;
        closeContextMenu();
        if (rail.contains(event.target) || addPop.contains(event.target)) return;
        closeAddPop();
      }
      document.addEventListener("click", onDocumentClick);

      function onKeyDown(event) {
        if (event.key === "Escape") {
          closeContextMenu();
          closeAddPop();
        }
      }
      document.addEventListener("keydown", onKeyDown);

      document.body.append(rail, addPop, ctxMenu, panel, pill);

      function onResize() {
        layoutTitlebar();
        paintThumb();
      }
      window.addEventListener("resize", onResize);

      // The app can be re-themed while the plugin is mounted (light/dark skin,
      // appearance switch). Re-read the painted surface instead of caching it.
      var themeTimer = 0;
      function syncTheme() {
        if (disposed || applying) return;
        applyTheme(surface());
        layoutTitlebar();
        paintThumb();
      }
      function scheduleTheme() {
        window.clearTimeout(themeTimer);
        themeTimer = window.setTimeout(syncTheme, 60);
      }
      var themeObserver = new MutationObserver(scheduleTheme);
      ["class", "style", "data-theme", "data-appearance", "data-color-scheme"].forEach(
        function (attribute) {
          themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: [attribute]
          });
          themeObserver.observe(document.body, {
            attributes: true,
            attributeFilter: [attribute]
          });
        }
      );
      var colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
      if (colorScheme.addEventListener) colorScheme.addEventListener("change", scheduleTheme);
      else if (colorScheme.addListener) colorScheme.addListener(scheduleTheme);

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
          if (disposed) return;
          layoutTitlebar();
          paintThumb();
        }).catch(function () {});
      }
      renderRail();
      paintPicker();
      paintSites();
      paintMode();

      if (state.mode === "chat" && state.active !== null) {
        createGuest(viewFor(
          state.sites.filter(function (site) {
            return site.id === state.active;
          })[0]
        ));
      }

      return function () {
        disposed = true;
        window.clearTimeout(themeTimer);
        themeObserver.disconnect();
        if (colorScheme.removeEventListener) colorScheme.removeEventListener("change", scheduleTheme);
        else if (colorScheme.removeListener) colorScheme.removeListener(scheduleTheme);
        document.removeEventListener("click", onDocumentClick);
        document.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("resize", onResize);
        window.removeEventListener("pointerup", endDrag, true);
        window.removeEventListener("pointercancel", endDrag, true);
        window.removeEventListener("pointermove", moveRailDrag, true);
        window.removeEventListener("pointerup", endRailDrag, true);
        window.removeEventListener("pointercancel", endRailDrag, true);
        window.removeEventListener("blur", endRailDrag);
        destroyGuests();
        panel.remove();
        rail.remove();
        addPop.remove();
        ctxMenu.remove();
        pill.remove();
        style.remove();
        [
          "--cs-bg",
          "--cs-fg",
          "--cs-border",
          "--cs-pill",
          "--cs-hover",
          "--cs-active",
          "--cs-muted",
          "--cs-glass",
          "--cs-glass-border",
          "--cs-glass-highlight",
          "--cs-menu-bg"
        ].forEach(function (name) {
          document.documentElement.style.removeProperty(name);
        });
      };
    }

    // --------------------------------------------------------------------- api

    function apply(ctx) {
      ctx.effect(function () {
        return mount();
      });
    }

    module.exports = { apply: apply };
    return module.exports;
  }
});
