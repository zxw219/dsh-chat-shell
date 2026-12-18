# dsh-chat-shell

> 给 DeepSeek Harness 加一个 **Chat / Harness** 开关：
> 一键把整个窗口换成 DeepSeek、豆包或 ChatGPT 网页，再一键切回 Harness ——
> 会话、滚动位置、正在流式输出的回答全都不会丢。

<p>
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue.svg">
  <img alt="platform" src="https://img.shields.io/badge/platform-Windows%20desktop-0ea5e9">
  <img alt="build" src="https://img.shields.io/badge/build-none%20(plain%20ES%20modules)-22c55e">
  <img alt="dsh" src="https://img.shields.io/badge/DSH-0.3.0--rc.4%20desktop-4f46e5">
</p>

![一个标题栏里的 Chat 与 Harness](docs/titlebar.svg)

---

## 它做什么

DeepSeek Harness 是一个窗口、一套界面。这个插件在标题栏正中加了一个玻璃质感的
分段开关，旁边是站点按钮：

```
Harness                            Chat
┌────────────────────────────┐    ┌────────────────────────────┐
│  应用  编辑   Chat│Harness  │    │  应用  编辑  ⬤▾  Chat│Harness│
├────────────────────────────┤    ├────────────────────────────┤
│                            │    │                            │
│   原封不动的 Harness 界面   │ ⇄  │   一个真正的浏览器，打开    │
│   （会话、工具、任务）      │    │   chat.deepseek.com        │
│                            │    │   （或豆包 / ChatGPT）      │
└────────────────────────────┘    └────────────────────────────┘
```

两边常驻。切换是一次淡入淡出，不是一次页面加载：

* Harness 里的会话、滚动位置、正在跑的工具调用都不受影响；
* 每个 AI 网页只挂载一次，你切回 Harness 的时候，它那边的回答还在继续生成；
* 每个站点各自一个浏览器会话，三个账号的登录态互不覆盖。

## 功能

| | |
|---|---|
| **分段开关** | 标题栏正中的 `Chat \| Harness`。点标签切换，或者按住玻璃滑块拖到另一边松手。 |
| **站点按钮** | 真实品牌图标 + 小箭头，贴在开关左侧。点开选站点，或添加自己的站点。 |
| **三个预置站点** | DeepSeek、豆包、ChatGPT，各自独立的浏览器会话。 |
| **可添加任意网站** | 粘贴 URL 即可，名字取域名；自定义站点与预置站点并存。 |
| **秒切** | 站点只挂载一次，切换靠 CSS 显隐，不会销毁重建。 |
| **记住状态** | 上次的模式、上次的站点、站点列表，重载后都在。 |
| **跟随主题** | 从当前页面实时取色，App 换主题时自动重算，深色浅色都对。 |
| **优雅降级** | 浏览器版 DSH 没有桌面桥时，开关自己隐藏，不影响页面。 |

## 兼容性与安装

本仓库是 [lxg103/dsh-chat-shell](https://github.com/lxg103/dsh-chat-shell) 的分支。
0.5.3 对照 Windows 版 DeepSeek Harness **0.3.0-rc.4** 的客户端加载器和桌面桥适配。
已通过加载器导入和模拟 WebView 测试。实际网站登录和原生快捷键仍需在桌面端验收。

在 DSH 桌面版的插件管理中选择「添加插件」，填入本仓库地址
`https://github.com/zxw219/dsh-chat-shell`，也可以指定本地仓库目录。
已安装的用户请在插件管理中核对更新后的版本为 **0.5.3**。不要再手动重复注册
`chat-shell`，安装包已包含 `cordis.patch.yml`。

用独立对话窗口打开指定会话时，`?conversation=…` 窗口默认进入 Harness，
不会自动打开主窗口上次使用的网站。仍可手动切换到 Chat。
新添加的站点会共享，主窗口的上次模式和站点选择保持独立。

## 使用

* **切换** —— 点 `Chat` 或 `Harness`，或者拖动滑块。
* **换站点** —— 点开关左边那颗圆按钮。
* **添加站点** —— 打开菜单 → `＋ 添加 AI 网页` → 粘贴 URL → 回车。
* **回到 Harness** —— 一次点击，别的一切照旧。

插件只写一个本地偏好键：

```jsonc
// dsh-chat-shell:state
{
  "mode": "chat",                                  // "chat" | "harness"
  "active": "deepseek",                            // 当前站点的 id
  "sites": [{ "id": "deepseek", "label": "DeepSeek", "url": "https://chat.deepseek.com/" }]
}
```

想重置，在应用开发者工具里执行 `localStorage.removeItem("dsh-chat-shell:state")`
后重载即可。

## 登录状态

每个站点使用独立的内存分区。切换界面和失败重试会复用同一分区，完全退出
DSH 后可能需要重新登录。Chat Shell 本身不改写 `app.asar`。

[旧版登录补丁](docs/persistent-login.md) 会将应用归档替换为解包目录，
与 0.3 系列的独立窗口适配和回滚方式冲突。脚本只允许在 0.2.x 上执行
`build` 和 `apply`，0.3 系列请直接使用插件。

## 已知限制

* **仅桌面版。** 开关依赖桌面桥 `dshDesktop.browser`，浏览器版 DSH 不提供；插件会
  检测到这一点并自动隐藏。
* **桌面桥属于内部 API。** 0.3.0-rc.4 仍使用协议 1。缺少租约申请或释放方法时，开关会隐藏。
* **网址限制。** 支持 HTTP(S)，拒绝带用户名或密码的 URL。
* **内嵌浏览器由外壳上锁** —— 不下载、不弹权限、不允许嵌套 webview、不弹 HTTP 认证框。
  这是刻意的，本插件不会去放松它。
* **网站兼容性。** 个别站点可能限制内嵌浏览器，登录和跳转也受站点策略影响。
* **不做多开分屏** —— 每个站点一个标签页。

## 卸载

在 DSH 插件管理中移除 `dsh-chat-shell`。如果在 0.2.x 上使用过旧版登录补丁，
先按[旧版回滚说明](docs/persistent-login.md)恢复原始应用归档。

## 实现要点

<details>
<summary>60 秒版本</summary>

* 这是一个**客户端插件**：`lib/client.js` 是被 `window.__ModuleLoader__.load({ id, factory })`
  包起来的普通 ES 模块；`lib/index.js` 之所以存在，是因为加载器要求每个包在 host 侧
  也有一个 `apply`。
* 挂载时它不往 slot 树里注册任何东西，而是往 `document.body` 里画三个元素 —— 全屏面板、
  站点按钮、开关 —— 用 `z-index` 盖在外壳之上，并用 `-webkit-app-region: no-drag`
  保证标题栏仍然可点。
* 每个站点是一个 `<webview>`，通过内置侧栏浏览器使用的桌面接口创建。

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

  外壳只接受 `src` 为 `about:blank#<lease>` 的 webview，并会自己覆盖 web preferences，
  所以元素写错只会被拒绝，而不会悄悄用另一套权限跑起来。
* 配色从当前页面实时读取（`getComputedStyle`），折算成一组 CSS 自定义属性；App 换主题时
  通过 `MutationObserver`（`<html>`/`<body>`）与 `prefers-color-scheme` 重算。
* 没有构建步骤，没有依赖，自己也不发任何网络请求。

</details>

## 开发与验证

使用 Node.js 20 或更新版本，无需构建或安装依赖。

```powershell
node --check lib/client.js
node --test
node scripts/patch-persistent-login.mjs status
```

将环境变量 `DSH_EXTRACTED_ROOT` 指向可信的本地 DSH 解包根目录后运行
`node --test`，会额外用该版本的真实客户端加载器导入插件。

## 许可

[MIT](LICENSE)
