import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const client = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const tick = () => new Promise(resolve => setImmediate(resolve));

// Exercise the shipped client without an Electron process or network traffic.
class Element extends EventTarget {
  children = [];
  attributes = {};
  classList = new Set();
  style = {
    setProperty(key, value) { this[key] = value; },
    removeProperty(key) { delete this[key]; }
  };
  constructor(tag) {
    super();
    this.tag = tag;
    this.classList.contains = key => this.classList.has(key);
    this.classList.remove = key => this.classList.delete(key);
    this.classList.toggle = (key, on) => on ? this.classList.add(key) : this.classList.delete(key);
  }
  set className(value) { value.split(" ").forEach(name => this.classList.add(name)); }
  set textContent(value) { this.text = value; this.children = []; }
  setAttribute(key, value) { this.attributes[key] = value; }
  append(...nodes) {
    for (const node of nodes) {
      this.children.push(node);
      node.parent = this;
    }
  }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  getBoundingClientRect() { return { width: 50, left: 100 }; }
  fire(type, details) { this.dispatchEvent(Object.assign(new Event(type), details)); }
  click() { this.fire("click"); }
  focus() {}
  getURL() { return this.url || this.attributes.src; }
  async loadURL(url) { this.request = url; }
  find(key) {
    if (this.tag === key || this.classList.has(key) || this.text === key) return this;
    for (const node of this.children) {
      const hit = node.find(key);
      if (hit) return hit;
    }
  }
}

function mount({ state = { mode: "chat", active: "deepseek" }, search = "", acquire, product } = {}) {
  const releases = [], requests = [], timeouts = new Map();
  let storage = JSON.stringify(state), dispose, count = 0;
  const document = Object.assign(new EventTarget(), {
    body: new Element("body"), head: new Element("head"), documentElement: new Element("html"),
    createElement: tag => new Element(tag), querySelectorAll: () => []
  });
  const browser = {
    acquire(key) {
      requests.push(key);
      const lease = "lease-" + requests.length;
      return acquire ? acquire(key, lease) : Promise.resolve({ lease, partition: "partition-" + key });
    },
    async release(lease) { releases.push(lease); }
  };
  const window = Object.assign(new EventTarget(), {
    dshDesktop: product === undefined ? { protocolVersion: 1, browser } : product,
    location: { search }, matchMedia: () => ({}),
    setTimeout(fn, delay) { timeouts.set(++count, { fn, delay }); return count; },
    clearTimeout(id) { timeouts.delete(id); },
    __ModuleLoader__: { load({ id, factory }) {
      assert.equal(id, pkg.name);
      factory().apply({ effect(fn) { dispose = fn(); } });
    } }
  });
  vm.runInNewContext(client, {
    window, document, URL, URLSearchParams, navigator: { userAgent: "test" },
    localStorage: { getItem: () => storage, setItem: (_, value) => { storage = value; } },
    getComputedStyle: () => ({ backgroundColor: "rgb(255,255,255)" }),
    MutationObserver: class { observe() {} disconnect() {} }
  });
  return {
    document, find: key => document.body.find(key), dispose, releases, requests,
    saved: () => JSON.parse(storage),
    watchdog: () => [...timeouts.values()].find(t => t.delay === 15000)?.fn
  };
}

test("a missing, unsupported or incomplete desktop bridge mounts nothing", () => {
  for (const product of [null, {}, { protocolVersion: 2 }, { protocolVersion: 1, browser: {} }]) {
    const app = mount({ product });
    assert.equal(app.document.body.children.length, 0);
    app.dispose();
  }
});

test("rc.4 WebView attachment, shortcut marker, navigation and disposal", async () => {
  const app = mount();
  await tick();
  const view = app.find("webview");
  assert.equal(view.attributes["data-sidebar-browser-frame"], "webview");
  assert.equal(view.attributes.name, "lease-1");
  assert.equal(view.attributes.partition, "partition-chat-shell:deepseek");
  assert.equal(view.attributes.src, "about:blank#lease-1");
  assert.equal(view.request, undefined);
  view.fire("dom-ready");
  view.fire("did-finish-load");
  assert.ok(app.watchdog(), "the blank attachment document must not cancel the watchdog");
  assert.equal(view.request, "https://chat.deepseek.com/");
  view.url = view.request;
  view.fire("did-finish-load");
  view.fire("did-fail-load", { errorCode: -105, isMainFrame: false });
  assert.equal(app.find("chat-shell-status").style.display, "none");
  assert.equal(app.watchdog(), undefined);
  app.find("Harness").click();
  app.find("Chat").click();
  assert.equal(app.find("webview"), view);
  assert.deepEqual(app.requests, ["chat-shell:deepseek"]);
  app.dispose();
  assert.deepEqual(app.releases, ["lease-1"]);
  assert.equal(app.document.body.children.length, 0);
  assert.equal(app.document.head.children.length, 0);
  assert.equal(app.document.documentElement.style["--cs-menu-shadow"], undefined);
});

test("a conversation opens in Harness and never overwrites the primary window selection", async () => {
  const app = mount({ search: "?conversation=B" });
  assert.equal(app.find("chat-shell-panel").classList.has("chat-shell-open"), false);
  assert.equal(app.requests.length, 0);
  app.find("Chat").click();
  assert.equal(app.requests.length, 0);
  const input = app.find("chat-shell-input");
  input.value = "example.org:8443";
  app.find("添加").click();
  await tick();
  const state = app.saved();
  assert.equal(state.mode, "chat");
  assert.equal(state.active, "deepseek");
  assert.equal(state.sites.at(-1).url, "https://example.org:8443/");
  assert.equal(app.requests.length, 1);
  app.dispose();
});

test("invalid stored sites, credentials and non-web addresses do not create guests", () => {
  const app = mount({ state: { mode: "chat", sites: {}, active: "bad" } });
  for (const value of ["file:///etc", "javascript:alert(1)", "https://user:password@example.org/"]) {
    app.find("chat-shell-input").value = value;
    app.find("添加").click();
  }
  assert.deepEqual(app.requests, []);
  app.dispose();
});

test("a crashed guest releases once and late events cannot affect its replacement", async () => {
  const app = mount();
  await tick();
  const old = app.find("webview");
  old.fire("render-process-gone");
  old.fire("destroyed");
  assert.equal(app.find("webview"), undefined);
  assert.deepEqual(app.releases, ["lease-1"]);
  app.find("重新加载").click();
  await tick();
  old.fire("did-fail-load", { isMainFrame: true, errorCode: -101 });
  assert.ok(app.watchdog());
  assert.equal(app.find("webview").attributes.name, "lease-2");
  assert.deepEqual(app.requests, ["chat-shell:deepseek", "chat-shell:deepseek"]);
  app.dispose();
  assert.deepEqual(app.releases, ["lease-1", "lease-2"]);
});

test("late leases are released after timeout and unmount", async () => {
  const pending = [];
  const app = mount({ acquire: () => new Promise(resolve => pending.push(resolve)) });
  app.watchdog()();
  pending[0]({ lease: "late", partition: "p" });
  await tick();
  assert.deepEqual(app.releases, ["late"]);
  assert.ok(app.watchdog());
  app.dispose();
  pending[1]({ lease: "later", partition: "p" });
  await tick();
  assert.deepEqual(app.releases, ["late", "later"]);
  assert.equal(app.find("webview"), undefined);
});

test("a synchronous bridge error or malformed lease leaves a usable retry button", async () => {
  const app = mount({ acquire: (_, lease) => {
    if (lease === "lease-1") throw new Error("unavailable");
    return { lease };
  }});
  assert.equal(app.find("重新加载").style.display, "inline-flex");
  app.find("重新加载").click();
  await tick();
  assert.deepEqual(app.releases, ["lease-2"]);
  assert.equal(app.find("webview"), undefined);
  assert.equal(app.find("重新加载").style.display, "inline-flex");
  app.dispose();
});

const root = process.env.DSH_EXTRACTED_ROOT;
test("import through the installed DSH client module system", { skip: !root }, async () => {
  const target = { mode: "queue", pendingQueue: [], load(item) { this.pendingQueue.push(item); } };
  const scope = vm.createContext({ window: { __ModuleLoader__: target } });
  const file = join(root, "dsh/node_modules/@deepseek-ai/dsh-client-modules/lib/client.js");
  vm.runInContext(readFileSync(file, "utf8"), scope);
  const bootstrap = target.pendingQueue.shift();
  const api = bootstrap.factory();
  const id = pkg.name;
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const system = api.createClientModuleSystem(target, { id: bootstrap.id, exports: api }, {
    staticModules: [],
    boot: {
      rev: "test", release: { version },
      entries: [{ id, url: "/client.js", rev: "test", ...pkg.dsh.client }],
      batches: [{ phase: "application", url: "/batch.js", rev: "test", entries: [id] }]
    }
  });
  try {
    vm.runInContext(client, scope);
    assert.equal(typeof (await system.import(id)).apply, "function");
  } finally {
    await system.dispose();
  }
});
