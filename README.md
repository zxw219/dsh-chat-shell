# dsh-chat-shell

> A **Chat / Harness** switch for DeepSeek Harness:
> embed DeepSeek, Doubao or ChatGPT in the whole window, and get back to Harness
> with one click — without losing your conversation, your scroll position or a
> reply that is still streaming.

<p>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue.svg">
  <img alt="platform" src="https://img.shields.io/badge/platform-Windows%20desktop-0ea5e9">
  <img alt="build" src="https://img.shields.io/badge/build-none%20(plain%20ES%20modules)-22c55e">
  <img alt="dsh" src="https://img.shields.io/badge/DSH-0.3.0--rc.4%20desktop-4f46e5">
</p>

![Chat and Harness in one title bar](docs/titlebar.svg)

---

## What it does

DeepSeek Harness is one window with one interface. This plugin adds a second one:
a glass segmented switch in the title bar, with the sites you use beside it.

```
Harness                            Chat
┌────────────────────────────┐    ┌────────────────────────────┐
│  应用  编辑   Chat│Harness  │    │  应用  编辑  ⬤▾  Chat│Harness│
├────────────────────────────┤    ├────────────────────────────┤
│                            │    │                            │
│   the untouched DSH UI     │ ⇄  │   a real browser showing   │
│   (sessions, tools, tasks) │    │   chat.deepseek.com        │
│                            │    │   (or Doubao / ChatGPT)    │
└────────────────────────────┘    └────────────────────────────┘
```

Both sides stay alive. Switching is a fade, not a page load:

* the DSH session, its scroll position and any running tool call are untouched;
* every AI website stays mounted, so an answer that is still being generated
  keeps generating while you are looking at Harness;
* each site has its own session partition, so three logins do not overwrite each
  other.

## Features

| | |
|---|---|
| **Segmented switch** | `Chat \| Harness`, centred in the title bar. Click either label, or drag the glass thumb and drop it where you want it. |
| **Site button** | Real brand mark + a caret, left of the switch. Open it to pick a site, or to add one of your own. |
| **Three presets** | DeepSeek, Doubao (豆包), ChatGPT — each in its own browser session. |
| **Add any website** | Paste a URL; the label is derived from the hostname. Custom sites are stored next to the presets. |
| **Instant switching** | Sites are mounted once and toggled with CSS, never torn down on a switch. |
| **Remembers everything** | Last mode, last site and your site list survive a reload. |
| **Follows the theme** | Light and dark are detected from the live page and re-applied whenever the app theme changes. |
| **Fails soft** | On a browser-hosted DSH (no desktop bridge) the switch simply hides itself instead of breaking the page. |

## Compatibility and installation

This is a fork of [lxg103/dsh-chat-shell](https://github.com/lxg103/dsh-chat-shell).
Version **0.5.3** targets DeepSeek Harness **0.3.0-rc.4** on Windows. It was
tested with the rc.4 client module loader and simulated WebViews. Live website
sign-in and native shortcut delivery still need desktop verification.

In the DSH desktop plugin manager, add `https://github.com/zxw219/dsh-chat-shell`
or the local repository directory. After updating, check that the installed
version is **0.5.3**. The bundle already registers `chat-shell` through its
`cordis.patch.yml`.

Independent windows opened with `?conversation=…` start in Harness. They never
auto-load the primary window's Chat site. You can still switch manually. New
sites are shared, while the primary window keeps its own mode and selection.

## Use

* **Switch** — click `Chat` or `Harness`, or drag the thumb.
* **Pick a site** — click the round button left of the switch.
* **Add a site** — open the picker, choose `＋ 添加 AI 网页`, paste a URL, `Enter`.
* **Go back to Harness** — one click; nothing else changes.

The plugin keeps exactly one preference key in `localStorage`:

```jsonc
// dsh-chat-shell:state
{
  "mode": "chat",                                  // "chat" | "harness"
  "active": "deepseek",                            // id of the selected site
  "sites": [{ "id": "deepseek", "label": "DeepSeek", "url": "https://chat.deepseek.com/" }]
}
```

To reset everything, run `localStorage.removeItem("dsh-chat-shell:state")` in the
app's devtools and reload.

## Sign-in and restarts

The desktop shell uses an in-memory session partition for each site. Retries
reuse the same partition. Exiting DSH completely can require signing in again.
Chat Shell itself leaves `app.asar` untouched.

The [legacy login patch](docs/persistent-login.md) swaps the application
archive for an unpacked directory. This conflicts with the 0.3 conversation
window adapter's install and rollback process. The optional script now limits
`build` and `apply` to 0.2.x. On 0.3, use the plugin on its own.

## Limits worth knowing

* **Desktop only.** The switch needs the desktop bridge `dshDesktop.browser`,
  which the browser-hosted DSH does not expose. The plugin detects this and stays
  out of the way.
* **The desktop bridge is internal.** On 0.3.0-rc.4 it uses protocol 1. The
  switch hides if lease acquisition or release is unavailable.
* **Website URLs** must use HTTP(S) and contain no username or password.
* **The embedded browser is locked down by the shell** — no downloads, no
  permission prompts, no nested webviews, no HTTP authentication dialogs. That is
  deliberate and this plugin does not try to relax it.
* **Some sites restrict embedded browsers.** Website policies may affect
  rendering, sign-in and redirects.
* **One window per site is not on the roadmap** — each site is a single tab.

## Uninstall

Remove `dsh-chat-shell` in the desktop plugin manager. If you used the legacy
login patch on DSH 0.2.x, [restore the archive](docs/persistent-login.md) first.

## How it works

<details>
<summary>The 60-second version</summary>

* The package is a **client plugin**: `lib/client.js` is a plain ES module wrapped
  in `window.__ModuleLoader__.load({ id, factory })`, and `lib/index.js` exists
  only because the loader mounts every package on both sides.
* On mount it registers nothing into the slot tree. Instead it paints three
  elements into `document.body` — a full-screen panel, the site button and the
  switch — and positions them over the app shell (`z-index` above the layout,
  `-webkit-app-region: no-drag` so the title bar stays clickable).
* Each site becomes a `<webview>` created exactly the way the built-in sidebar
  browser creates it:

  ```js
  const { lease, partition } = await window.dshDesktop.browser.acquire("chat-shell:" + site.id);
  const view = document.createElement("webview");
  view.setAttribute("data-sidebar-browser-frame", "webview");
  view.setAttribute("name", lease);
  view.setAttribute("partition", partition);
  view.setAttribute("allowpopups", "");
  view.setAttribute("src", "about:blank#" + lease);
  view.addEventListener("dom-ready", () => view.loadURL(site.url), { once: true });
  ```

  The shell only attaches a webview whose `src` is `about:blank#<lease>` and
  overwrites the web preferences itself, so a wrong element is rejected rather
  than silently running with different privileges.
* Colours are read from the live page (`getComputedStyle`), turned into a small
  palette of CSS custom properties, and recomputed when the app theme changes
  (`MutationObserver` on `<html>`/`<body>` + `prefers-color-scheme`).
* No build step, no dependencies, no network requests of its own.

</details>

## Development

Use Node.js 20 or later. No install or build step is needed.

```bash
node --check lib/client.js
node --test
node scripts/patch-persistent-login.mjs status
```

Set `DSH_EXTRACTED_ROOT` to a trusted local extraction of the desktop archive
before running `node --test` to include the real DSH client loader import test.

## License

[MIT](LICENSE)
