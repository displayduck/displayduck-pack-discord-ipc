const Ce = () => typeof crypto < "u" && typeof crypto.randomUUID == "function" ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
class Ae {
  constructor() {
    this.pending = /* @__PURE__ */ new Map(), this.subscribers = /* @__PURE__ */ new Map(), this.handleMessage = (e) => {
      const t = e.data;
      if (!(!t || typeof t != "object")) {
        if (t.kind === "response") {
          this.handleResponse(t);
          return;
        }
        t.kind === "push" && this.handlePush(t);
      }
    }, self.addEventListener("message", this.handleMessage);
  }
  call(e, t) {
    const i = Ce(), s = { kind: "request", id: i, method: e, params: t };
    return new Promise((r, a) => {
      this.pending.set(i, { resolve: r, reject: a }), self.postMessage(s);
    });
  }
  emit(e, t) {
    const i = { kind: "event", method: e, params: t };
    self.postMessage(i);
  }
  subscribe(e, t) {
    let i = this.subscribers.get(e);
    return i || (i = /* @__PURE__ */ new Set(), this.subscribers.set(e, i)), i.add(t), () => {
      i?.delete(t);
    };
  }
  handleResponse(e) {
    const t = this.pending.get(e.id);
    t && (this.pending.delete(e.id), e.ok ? t.resolve(e.result) : t.reject(new Error(e.error ?? "RPC call failed.")));
  }
  handlePush(e) {
    const t = this.subscribers.get(e.channel);
    if (t?.size)
      for (const i of [...t])
        i(e.payload);
  }
}
let G = null;
const w = () => (G || (G = new Ae()), G), be = (n) => String(n ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"), Y = /* @__PURE__ */ new Set(), q = (n, e) => {
  try {
    return n.run(e);
  } catch (t) {
    return Y.has(n.source) || (Y.add(n.source), console.warn(`[DisplayDuck] Template expression failed: {{ ${n.source} }}`, t)), "";
  }
}, H = (n, e) => {
  let t = "";
  for (const i of n) {
    if (i.type === "text") {
      t += i.value;
      continue;
    }
    if (i.type === "expr") {
      t += be(q(i, e));
      continue;
    }
    if (i.type === "if") {
      q(i, e) && (t += H(i.children, e));
      continue;
    }
    const s = q(i, e);
    if (Array.isArray(s))
      for (const r of s) {
        const a = Object.create(e);
        a.__item = r, t += H(i.children, a);
      }
  }
  return t;
}, we = (n, e) => H(n, e), Re = (n) => {
  if (typeof n != "function")
    return !1;
  const e = n;
  return e._isSignal === !0 && typeof e.set == "function" && typeof e.subscribe == "function";
}, ke = (n) => {
  let e = n;
  const t = /* @__PURE__ */ new Set(), i = (() => e);
  return i._isSignal = !0, i.set = (s) => {
    if (!Object.is(e, s)) {
      e = s;
      for (const r of t)
        r(e);
    }
  }, i.update = (s) => {
    i.set(s(e));
  }, i.subscribe = (s) => (t.add(s), () => t.delete(s)), i;
}, Oe = /* @__PURE__ */ new Set([
  // Worker/message-channel plumbing the RPC layer itself needs.
  "self",
  "postMessage",
  "addEventListener",
  "removeEventListener",
  "dispatchEvent",
  "onmessage",
  "onmessageerror",
  "onerror",
  "onunhandledrejection",
  "onrejectionhandled",
  "name",
  "close",
  // Timers / scheduling.
  "setTimeout",
  "clearTimeout",
  "setInterval",
  "clearInterval",
  "queueMicrotask",
  // Pure computation / encoding -- no network, no storage, no cross-context reach.
  "crypto",
  "Crypto",
  "CryptoKey",
  "SubtleCrypto",
  "TextEncoder",
  "TextDecoder",
  "structuredClone",
  "atob",
  "btoa",
  "URL",
  "URLSearchParams",
  "AbortController",
  "AbortSignal",
  // Pure string -> detached-tree parsing, no network/storage/rendering side
  // effects (parsed <script> tags are inert) -- safe to keep in a worker.
  "DOMParser",
  "XMLSerializer",
  "console",
  "performance",
  "Performance",
  "PerformanceEntry",
  "PerformanceMark",
  "PerformanceMeasure",
  // Standard ECMAScript built-ins.
  "Object",
  "Array",
  "Function",
  "Boolean",
  "Symbol",
  "Error",
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "TypeError",
  "URIError",
  "AggregateError",
  "Number",
  "BigInt",
  "Math",
  "Date",
  "String",
  "RegExp",
  "JSON",
  "Promise",
  "Proxy",
  "Reflect",
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
  "WeakRef",
  "FinalizationRegistry",
  "ArrayBuffer",
  "SharedArrayBuffer",
  "DataView",
  "Int8Array",
  "Uint8Array",
  "Uint8ClampedArray",
  "Int16Array",
  "Uint16Array",
  "Int32Array",
  "Uint32Array",
  "Float32Array",
  "Float64Array",
  "BigInt64Array",
  "BigUint64Array",
  "globalThis",
  "undefined",
  "NaN",
  "Infinity",
  "parseInt",
  "parseFloat",
  "isNaN",
  "isFinite",
  "encodeURIComponent",
  "decodeURIComponent",
  "encodeURI",
  "decodeURI"
]), Ne = () => {
  const n = self;
  for (const e of Object.getOwnPropertyNames(n))
    if (!Oe.has(e))
      try {
        delete n[e];
      } catch {
      }
};
Ne();
const De = (n, e) => {
  const t = [];
  for (const i of Object.keys(n)) {
    const s = n[i];
    Re(s) && t.push(s.subscribe(() => e()));
  }
  return () => {
    for (const i of t)
      i();
  };
}, xe = (n, e) => new Proxy(
  { payload: e },
  {
    get(t, i) {
      if (typeof i != "string")
        return;
      if (i in t)
        return t[i];
      const s = n[i];
      return typeof s == "function" ? s.bind(n) : s;
    },
    has(t, i) {
      return typeof i != "string" ? !1 : i in t || i in n;
    }
  }
), $ = "{{ASSETS}}", Pe = /\{\{pack-install-path\}\}\/([^"')\s]+)/g, se = (n, e) => {
  const t = e.trim().replace(/^\.\/+/, "").replace(/^\/+/, "");
  return !n || !t ? e : `${n.replace(/\/+$/, "")}/${t}`;
}, K = (n, e) => {
  if (!e)
    return n;
  let t = n;
  return t.includes($) && (t = t.replaceAll($, e)), t.replace(Pe, (i, s) => se(e, s));
};
class Le {
  constructor(e, t) {
    this.rpc = e, this.selector = t;
  }
  setText(e) {
    this.rpc.emit("dom.setText", { selector: this.selector, text: e });
  }
  setAttribute(e, t) {
    this.rpc.emit("dom.setAttribute", { selector: this.selector, name: e, value: t });
  }
  removeAttribute(e) {
    this.rpc.emit("dom.removeAttribute", { selector: this.selector, name: e });
  }
  setStyle(e, t) {
    this.rpc.emit("dom.setStyle", { selector: this.selector, property: e, value: t });
  }
  addClass(...e) {
    this.rpc.emit("dom.addClass", { selector: this.selector, names: e });
  }
  removeClass(...e) {
    this.rpc.emit("dom.removeClass", { selector: this.selector, names: e });
  }
  toggleClass(e, t) {
    this.rpc.emit("dom.toggleClass", { selector: this.selector, name: e, on: t });
  }
  async getRect() {
    return this.rpc.call("dom.getRect", { selector: this.selector });
  }
}
let Ue = class {
  get config() {
    return this._getConfig();
  }
  /** The full payload the host mounted this widget with (id, name,
   * directory, configuredWidgetId, config) -- most packs only need
   * `config`, but this is available for cases that need the widget's own
   * identity, e.g. distinguishing which manifest entry a shared bundle is
   * running as. */
  get payload() {
    return this._getPayload();
  }
  on(e, t, i) {
    return this._onRegister(e, t, i);
  }
  /** Pushed by the host's real ResizeObserver on the mount element -- a
   * worker can't do a synchronous getBoundingClientRect() read cheaply
   * (every read would be a round-trip), so this is push, not pull. */
  onResize(e) {
    return this._onResizeRegister(e);
  }
  /** Internal: called once by createWidgetClass() right after construction. */
  _attach(e) {
    this.dom = e.dom, this.assets = e.assets, this.network = e.network, this.media = e.media, this.audio = e.audio, this.metrics = e.metrics, this.storage = e.storage, this.permissions = e.permissions, this.app = e.app, this._getConfig = e.getConfig, this._getPayload = e.getPayload, this._onRegister = e.onRegister, this._onResizeRegister = e.onResizeRegister;
  }
};
const Ve = (n, e) => {
  const t = w();
  let i = null, s = {}, r = {}, a = "", l = [], o = [], p = !1, f = !1, S = () => {
  };
  const T = /* @__PURE__ */ new Map();
  let R = null;
  const k = (c, d, m) => {
    let _ = T.get(c);
    _ || (_ = /* @__PURE__ */ new Map(), T.set(c, _));
    let C = _.get(d);
    return C || (C = /* @__PURE__ */ new Set(), _.set(d, C), t.emit("on.register", { eventName: c, selector: d })), C.add(m), R ??= t.subscribe("dom-event", (B) => {
      const b = B, L = T.get(b.eventName)?.get(b.selector);
      if (L)
        for (const ve of [...L])
          ve(b);
    }), () => {
      C?.delete(m);
    };
  }, v = /* @__PURE__ */ new Set();
  let O = null;
  const ue = (c) => (v.add(c), O ??= t.subscribe("resize", (d) => {
    const m = d;
    for (const _ of [...v])
      _(m);
  }), () => {
    v.delete(c);
  }), pe = {
    fetch: (c) => t.call("network.fetch", { url: c }),
    fetchAsDataUrl: (c) => t.call("network.fetchAsDataUrl", { url: c }),
    checkIframeEmbeddable: (c) => t.call("app.checkIframeEmbeddable", { url: c }),
    request: (c, d) => t.call("network.request", {
      url: c,
      method: d?.method ?? "GET",
      headers: d?.headers,
      body: d?.body
    })
  }, fe = {
    get: (c) => t.call("storage.get", { key: c }),
    set: (c, d) => t.call("storage.set", { key: c, value: d }),
    remove: (c) => t.call("storage.remove", { key: c })
  }, V = /* @__PURE__ */ new Map();
  let F = null;
  const Ee = {
    playHls: (c) => t.call("media.playHls", { url: c }),
    stop: () => t.call("media.stop"),
    setVolume: (c) => t.call("media.setVolume", { volume: c }),
    setMuted: (c) => t.call("media.setMuted", { muted: c }),
    on: (c, d) => {
      let m = V.get(c);
      return m || (m = /* @__PURE__ */ new Set(), V.set(c, m)), m.add(d), F ??= t.subscribe("media-event", (_) => {
        const { eventName: C, detail: B } = _, b = V.get(C);
        if (b)
          for (const L of [...b])
            L(B);
      }), () => {
        m?.delete(d);
      };
    }
  }, me = {
    listDevices: (c) => t.call("audio.listDevices", { vendor: c }),
    setVolume: (c, d, m) => t.call("audio.setVolume", { vendor: c, deviceId: d, volumePercent: m }),
    setMuted: (c, d, m) => t.call("audio.setMuted", { vendor: c, deviceId: d, muted: m })
  };
  let W = null, N = null;
  const ge = {
    subscribe: (c, d) => (N = d, W ??= t.subscribe("metrics-update", (m) => {
      N?.(m);
    }), t.call("metrics.subscribe", { intervalMs: c }), () => {
      N = null, t.call("metrics.unsubscribe").catch(() => {
      });
    })
  }, Te = {
    has: (c) => l.includes(c),
    get requested() {
      return o;
    }
  }, Se = {
    setLoading: (c) => t.emit("app.setLoading", { loading: c }),
    focusView: () => t.call("app.focusView"),
    setRequireFocus: (c) => t.call("app.setRequireFocus", { required: c }),
    isViewFocused: () => t.call("app.isViewFocused"),
    switchView: (c) => t.call("app.switchView", { viewNumber: c })
  }, ye = {
    query: (c) => new Le(t, c)
  }, _e = {
    resolve: (c) => se(a, c)
  }, M = () => {
    if (p = !1, !i || f)
      return;
    const c = xe(i, s), d = K(we(e.template, c), a), m = K(e.styles, a);
    t.emit("render", { html: d, styles: m }), i.afterRender?.();
  }, Ie = () => {
    p || f || (p = !0, queueMicrotask(() => {
      !f && p && M();
    }));
  };
  t.subscribe("init", (c) => {
    const d = c;
    s = d.payload ?? {}, r = d.config ?? {}, a = d.assetsBaseUrl ?? "", l = d.grantedPermissions ?? [], o = d.requestedPermissions ?? [], i = new n(), i._attach({
      dom: ye,
      assets: _e,
      network: pe,
      media: Ee,
      audio: me,
      metrics: ge,
      storage: fe,
      permissions: Te,
      app: Se,
      getConfig: () => r,
      getPayload: () => s,
      onRegister: k,
      onResizeRegister: ue
    }), S = De(i, Ie), i.onInit?.(), M();
  }), t.subscribe("payload-update", (c) => {
    const d = c;
    s = d.payload ?? {}, r = d.config ?? {}, i?.onUpdate?.(s), M();
  }), t.subscribe("destroy", () => {
    f = !0, p = !1, S(), R?.(), O?.(), F?.(), W?.(), N && (N = null, t.call("metrics.unsubscribe").catch(() => {
    })), i?.onDestroy?.();
  }), t.emit("ready");
}, j = (n) => {
  let e = "";
  for (let t = 0; t < n.length; t += 1)
    e += String.fromCharCode(n[t]);
  return btoa(e);
}, Me = (n) => {
  const e = atob(n), t = new Uint8Array(e.length);
  for (let i = 0; i < e.length; i += 1)
    t[i] = e.charCodeAt(i);
  return t;
}, J = (n) => n instanceof Uint8Array ? n : n instanceof ArrayBuffer ? new Uint8Array(n) : Uint8Array.from(n), Be = (n, e) => {
  let t = 2166136261;
  for (const i of `${n}\0${e}`)
    t ^= i.charCodeAt(0), t = Math.imul(t, 16777619);
  return `ipc-${(t >>> 0).toString(16)}`;
};
class Ge {
  constructor(e) {
    this.connected = !1, this.listeners = {
      open: /* @__PURE__ */ new Set(),
      data: /* @__PURE__ */ new Set(),
      close: /* @__PURE__ */ new Set()
    }, this.pushUnsubscribers = null, this.endpoint = String(e.endpoint ?? "").trim();
    const t = String(e.scope ?? "default").trim() || "default";
    this.sessionId = String(e.sessionId ?? "").trim() || Be(t, this.endpoint);
  }
  async connect() {
    return this.connectWithInitialWrite();
  }
  async connectWithInitialWrite(e) {
    if (!this.endpoint)
      throw new Error("Missing IPC endpoint.");
    this.ensurePushSubscriptions();
    try {
      return await w().call("ipc.connect", {
        sessionId: this.sessionId,
        endpoint: this.endpoint,
        initialDataBase64: e ? j(J(e)) : null
      }), this.connected = !0, this.emit("open", { sessionId: this.sessionId, endpoint: this.endpoint }), !0;
    } catch (t) {
      throw this.connected = !1, t;
    }
  }
  async write(e) {
    const t = J(e);
    try {
      await w().call("ipc.write", {
        sessionId: this.sessionId,
        dataBase64: j(t)
      });
    } catch (i) {
      this.connected = !1;
      const s = i instanceof Error ? i.message : typeof i == "string" ? i : "IPC transport write failed";
      throw this.emit("close", { sessionId: this.sessionId, endpoint: this.endpoint, error: s }), i;
    }
  }
  async send(e) {
    await this.write(e);
  }
  async close() {
    try {
      await w().call("ipc.disconnect", { sessionId: this.sessionId });
    } finally {
      this.connected = !1;
    }
  }
  async destroy() {
    await this.close();
  }
  on(e, t) {
    return this.listeners[e].add(t), () => {
      this.listeners[e].delete(t);
    };
  }
  ensurePushSubscriptions() {
    if (this.pushUnsubscribers)
      return;
    const e = w();
    this.pushUnsubscribers = [
      e.subscribe("ipc-data", (t) => {
        const i = t;
        i.sessionId === this.sessionId && this.emit("data", Me(i.dataBase64));
      }),
      e.subscribe("ipc-close", (t) => {
        const i = t;
        i.sessionId === this.sessionId && (this.connected = !1, this.emit("close", i));
      })
    ];
  }
  emit(e, t) {
    for (const i of this.listeners[e])
      i(t);
  }
}
const re = async (n) => {
  const e = String(n ?? "").trim();
  return e ? w().call("ipc.endpointExists", { endpoint: e }) : !1;
};
class ae {
  constructor() {
    this.listenersMap = /* @__PURE__ */ new Map();
  }
  addListener(e, t) {
    return this.on(e, t);
  }
  on(e, t) {
    const i = this.listenersMap.get(e) ?? [];
    return i.push({ listener: t, once: !1 }), this.listenersMap.set(e, i), this;
  }
  once(e, t) {
    const i = this.listenersMap.get(e) ?? [];
    return i.push({ listener: t, once: !0 }), this.listenersMap.set(e, i), this;
  }
  off(e, t) {
    return this.removeListener(e, t);
  }
  removeListener(e, t) {
    const i = this.listenersMap.get(e);
    if (!i?.length)
      return this;
    const s = i.filter((r) => r.listener !== t);
    return s.length > 0 ? this.listenersMap.set(e, s) : this.listenersMap.delete(e), this;
  }
  removeAllListeners(e) {
    return e === void 0 ? (this.listenersMap.clear(), this) : (this.listenersMap.delete(e), this);
  }
  emit(e, ...t) {
    const i = this.listenersMap.get(e);
    if (!i?.length)
      return !1;
    const s = [...i];
    for (const r of s)
      r.listener(...t), r.once && this.removeListener(e, r.listener);
    return !0;
  }
  listeners(e) {
    return (this.listenersMap.get(e) ?? []).map((t) => t.listener);
  }
  listenerCount(e) {
    return this.listeners(e).length;
  }
}
const oe = () => {
  if (typeof crypto < "u" && typeof crypto.randomUUID == "function")
    return crypto.randomUUID();
  let n = "";
  for (let e = 0; e < 32; e += 1) {
    (e === 8 || e === 12 || e === 16 || e === 20) && (n += "-");
    let t;
    if (e === 12)
      t = 4;
    else {
      const i = Math.random() * 16 | 0;
      t = e === 16 ? i & 3 | 8 : i;
    }
    n += t.toString(16);
  }
  return n;
}, A = {
  HANDSHAKE: 0,
  FRAME: 1,
  CLOSE: 2,
  PING: 3,
  PONG: 4
}, Q = 3, qe = 250, ze = 15e3;
let D = null, x = null;
const He = new TextEncoder(), Fe = new TextDecoder(), ce = (n) => {
  const e = Array.isArray(n.options?.ipcEndpoints) ? n.options.ipcEndpoints.filter((i) => typeof i == "string" && i.trim().length > 0) : [];
  if (e.length > 0)
    return e;
  const t = [];
  for (const i of ["discord-ipc", "discord-canary-ipc", "discord-ptb-ipc"])
    for (let s = 0; s < 10; s++)
      t.push(`\\\\.\\pipe\\${i}-${s}`, `/tmp/${i}-${s}`);
  return t;
}, We = (n) => Array.isArray(n.options?.ipcEndpoints) && n.options.ipcEndpoints.some((e) => typeof e == "string" && e.trim().length > 0), Ye = async (n) => {
  const e = ce(n), t = e.join("\0");
  if (D && D.key === t && D.expiresAt > Date.now())
    return D.endpoints;
  if (x?.key === t)
    return x.promise;
  const i = Promise.all(
    e.map(async (s) => ({
      endpoint: s,
      exists: await re(s).catch(() => !1)
    }))
  ).then((s) => {
    const r = s.filter((a) => a.exists).map((a) => a.endpoint);
    return D = {
      key: t,
      endpoints: r,
      expiresAt: Date.now() + ze
    }, r;
  }).finally(() => {
    x?.key === t && (x = null);
  });
  return x = { key: t, promise: i }, i;
}, $e = (n, e) => {
  let t = 2166136261;
  for (const i of `discord:${n ?? ""}\0${e}`)
    t ^= i.charCodeAt(0), t = Math.imul(t, 16777619);
  return `displayduck-discord-ipc-${(t >>> 0).toString(16)}`;
}, Ke = (n, e) => {
  const t = new Uint8Array(n.length + e.length);
  return t.set(n, 0), t.set(e, n.length), t;
}, je = (n) => new Promise((e) => {
  setTimeout(e, n);
}), X = (n) => {
  if (n instanceof Error)
    return n;
  if (n && typeof n == "object") {
    const e = n, t = String(e.message ?? "").trim(), i = typeof e.code == "number" || typeof e.code == "string" ? String(e.code).trim() : "";
    if (t || i) {
      const s = new Error(
        [t, i ? `(code ${i})` : ""].filter(Boolean).join(" ")
      );
      return i && (s.code = i), s;
    }
  }
  return new Error(String(n ?? "connection closed"));
}, Z = (n, e) => {
  const t = He.encode(JSON.stringify(e)), i = new Uint8Array(8 + t.length), s = new DataView(i.buffer);
  return s.setInt32(0, n, !0), s.setInt32(4, t.length, !0), i.set(t, 8), i;
};
class Je extends ae {
  constructor(e) {
    super(), this.socket = null, this.buffer = new Uint8Array(0), this.connectPromise = null, this.connectionGeneration = 0, this.client = e;
  }
  async connect() {
    if (this.socket)
      return;
    if (this.connectPromise)
      return this.connectPromise;
    const e = this.connectionGeneration;
    return this.connectPromise = this.connectInternal(e).finally(() => {
      this.connectPromise = null;
    }), this.connectPromise;
  }
  send(e, t = A.FRAME) {
    if (!this.socket)
      throw new Error("IPC transport is not connected");
    const i = this.socket;
    i.write(Z(t, e)).catch((s) => {
      this.socket === i && (this.socket = null), this.emit("close", s instanceof Error ? s : new Error(String(s)));
    });
  }
  async close() {
    if (this.connectionGeneration += 1, this.connectPromise = null, !this.socket) {
      this.buffer = new Uint8Array(0);
      return;
    }
    const e = this.socket;
    this.socket = null, this.buffer = new Uint8Array(0), await e.close();
  }
  ping() {
    this.send(oe(), A.PING);
  }
  decode(e) {
    for (this.buffer = Ke(this.buffer, e); this.buffer.length >= 8; ) {
      const t = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength), i = t.getInt32(0, !0), r = 8 + t.getInt32(4, !0);
      if (this.buffer.length < r)
        return;
      const a = this.buffer.slice(8, r);
      this.buffer = this.buffer.slice(r);
      let l = null;
      try {
        l = JSON.parse(Fe.decode(a));
      } catch {
        continue;
      }
      if (i === A.PING) {
        this.send(l, A.PONG);
        continue;
      }
      if (i === A.FRAME) {
        if (!l || typeof l != "object")
          continue;
        this.emit("message", l);
        continue;
      }
      i === A.CLOSE && this.emit("close", X(l));
    }
  }
  async connectInternal(e) {
    this.buffer = new Uint8Array(0);
    const t = ce(this.client), i = await Ye(this.client);
    if (e !== this.connectionGeneration)
      throw new Error("Discord IPC connection was cancelled.");
    const s = i.length > 0 ? i : We(this.client) ? t : [];
    let r = null;
    if (s.length === 0)
      throw new Error("Discord IPC endpoint is not available.");
    for (let a = 0; a < Q; a += 1) {
      for (const l of s) {
        const o = new Ge({
          endpoint: l,
          sessionId: $e(this.client.clientId, l)
        }), p = o.on("open", () => {
          this.emit("open");
        }), f = o.on("data", (T) => {
          this.decode(T);
        }), S = o.on("close", (T) => {
          this.socket === o && (this.socket = null), this.buffer = new Uint8Array(0), this.emit("close", T.error ? new Error(T.error) : X(T));
        });
        try {
          if (await o.connectWithInitialWrite(
            Z(A.HANDSHAKE, {
              v: 1,
              client_id: this.client.clientId
            })
          ), e !== this.connectionGeneration)
            throw await o.close().catch(() => {
            }), new Error("Discord IPC connection was cancelled.");
          this.socket = o;
          return;
        } catch (T) {
          p(), f(), S(), await o.close().catch(() => {
          }), r = T;
        }
      }
      a < Q - 1 && await je(qe * (a + 1));
    }
    throw i.length > 0 ? r instanceof Error ? r : new Error("Discord IPC endpoint is available, but the connection did not complete.") : r instanceof Error ? r : new Error("Could not connect");
  }
}
const le = (n) => {
  const e = {};
  for (const t of n)
    e[t] = t;
  return e;
}, h = le([
  "DISPATCH",
  "AUTHORIZE",
  "AUTHENTICATE",
  "GET_GUILD",
  "GET_GUILDS",
  "GET_CHANNEL",
  "GET_CHANNELS",
  "CREATE_CHANNEL_INVITE",
  "GET_RELATIONSHIPS",
  "GET_USER",
  "SUBSCRIBE",
  "UNSUBSCRIBE",
  "SET_USER_VOICE_SETTINGS",
  "SET_USER_VOICE_SETTINGS_2",
  "SELECT_VOICE_CHANNEL",
  "GET_SELECTED_VOICE_CHANNEL",
  "SELECT_TEXT_CHANNEL",
  "GET_VOICE_SETTINGS",
  "SET_VOICE_SETTINGS_2",
  "SET_VOICE_SETTINGS",
  "CAPTURE_SHORTCUT",
  "SET_ACTIVITY",
  "SEND_ACTIVITY_JOIN_INVITE",
  "SEND_ACTIVITY_JOIN_REQUEST",
  "CLOSE_ACTIVITY_JOIN_REQUEST",
  "ACTIVITY_INVITE_USER",
  "ACCEPT_ACTIVITY_INVITE",
  "INVITE_BROWSER",
  "DEEP_LINK",
  "CONNECTIONS_CALLBACK",
  "BRAINTREE_POPUP_BRIDGE_CALLBACK",
  "GIFT_CODE_BROWSER",
  "GUILD_TEMPLATE_BROWSER",
  "OVERLAY",
  "BROWSER_HANDOFF",
  "SET_CERTIFIED_DEVICES",
  "GET_IMAGE",
  "CREATE_LOBBY",
  "UPDATE_LOBBY",
  "DELETE_LOBBY",
  "UPDATE_LOBBY_MEMBER",
  "CONNECT_TO_LOBBY",
  "DISCONNECT_FROM_LOBBY",
  "SEND_TO_LOBBY",
  "SEARCH_LOBBIES",
  "CONNECT_TO_LOBBY_VOICE",
  "DISCONNECT_FROM_LOBBY_VOICE",
  "SET_OVERLAY_LOCKED",
  "OPEN_OVERLAY_ACTIVITY_INVITE",
  "OPEN_OVERLAY_GUILD_INVITE",
  "OPEN_OVERLAY_VOICE_SETTINGS",
  "VALIDATE_APPLICATION",
  "GET_ENTITLEMENT_TICKET",
  "GET_APPLICATION_TICKET",
  "START_PURCHASE",
  "GET_SKUS",
  "GET_ENTITLEMENTS",
  "GET_NETWORKING_CONFIG",
  "NETWORKING_SYSTEM_METRICS",
  "NETWORKING_PEER_METRICS",
  "NETWORKING_CREATE_TOKEN",
  "SET_USER_ACHIEVEMENT",
  "GET_USER_ACHIEVEMENTS",
  "PUSH_TO_TALK",
  "TOGGLE_VIDEO",
  "TOGGLE_SCREENSHARE",
  "GET_SOUNDBOARD_SOUNDS",
  "PLAY_SOUNDBOARD_SOUND"
]), E = le([
  "CURRENT_USER_UPDATE",
  "GUILD_STATUS",
  "GUILD_CREATE",
  "CHANNEL_CREATE",
  "RELATIONSHIP_UPDATE",
  "VOICE_CHANNEL_SELECT",
  "VOICE_STATE_CREATE",
  "VOICE_STATE_DELETE",
  "VOICE_STATE_UPDATE",
  "VOICE_SETTINGS_UPDATE",
  "VOICE_SETTINGS_UPDATE_2",
  "VOICE_CONNECTION_STATUS",
  "SPEAKING_START",
  "SPEAKING_STOP",
  "GAME_JOIN",
  "GAME_SPECTATE",
  "ACTIVITY_JOIN",
  "ACTIVITY_JOIN_REQUEST",
  "ACTIVITY_SPECTATE",
  "ACTIVITY_INVITE",
  "NOTIFICATION_CREATE",
  "MESSAGE_CREATE",
  "MESSAGE_UPDATE",
  "MESSAGE_DELETE",
  "LOBBY_DELETE",
  "LOBBY_UPDATE",
  "LOBBY_MEMBER_CONNECT",
  "LOBBY_MEMBER_DISCONNECT",
  "LOBBY_MEMBER_UPDATE",
  "LOBBY_MESSAGE",
  "CAPTURE_SHORTCUT_CHANGE",
  "OVERLAY",
  "OVERLAY_UPDATE",
  "ENTITLEMENT_CREATE",
  "ENTITLEMENT_DELETE",
  "USER_ACHIEVEMENT_UPDATE",
  "READY",
  "ERROR"
]), Qe = {
  NONE: 0,
  FRIEND: 1,
  BLOCKED: 2,
  PENDING_INCOMING: 3,
  PENDING_OUTGOING: 4,
  IMPLICIT: 5
}, Xe = 8e3, Ze = 1e4, et = 1500, ee = (n, e) => `${n}${JSON.stringify(e)}`, te = (n, e) => {
  const t = typeof e.pid == "number" ? e.pid : void 0;
  return typeof t == "number" ? t : typeof n.pid == "number" ? n.pid : 0;
}, z = (n) => {
  const e = new URLSearchParams();
  for (const [t, i] of Object.entries(n)) {
    if (typeof i != "string")
      continue;
    const s = i.trim();
    s && e.set(t, s);
  }
  return e;
}, tt = (n) => {
  if (!n || typeof n != "object")
    return "";
  const e = "error" in n && typeof n.error == "string" ? n.error : "", t = "error_description" in n && typeof n.error_description == "string" ? n.error_description : "";
  return [e, t].filter(Boolean).join(": ");
}, he = (n) => {
  let e = "";
  for (const t of n)
    e += String.fromCharCode(t);
  return btoa(e).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}, it = () => {
  const n = new Uint8Array(48);
  return crypto.getRandomValues(n), he(n);
}, nt = async (n) => {
  const e = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(n));
  return he(new Uint8Array(e));
};
class st extends ae {
  constructor(e = {}) {
    super(), this.accessToken = null, this.refreshToken = null, this.clientId = null, this.application = null, this.user = null, this.endpoint = "https://discord.com/api/v10", this._expecting = /* @__PURE__ */ new Map(), this._subscriptions = /* @__PURE__ */ new Map(), this.rpcSubscriptions = /* @__PURE__ */ new Map(), this.options = e, this.transport = new Je(this), this.transport.on("message", this._onRpcMessage.bind(this)), this.transport.on("close", (t) => {
      this._expecting.forEach((i) => {
        i.timeout && clearTimeout(i.timeout), i.reject(t instanceof Error ? t : new Error("connection closed"));
      }), this._expecting.clear(), this.rpcSubscriptions.clear(), this._connectPromise = void 0, this.emit("disconnected", t instanceof Error ? t : new Error("connection closed"));
    });
  }
  on(e, t) {
    return super.on(e, t);
  }
  off(e, t) {
    return super.off(e, t);
  }
  once(e, t) {
    return super.once(e, t);
  }
  emit(e, ...t) {
    return super.emit(e, ...t);
  }
  async fetch(e, t, { data: i, query: s } = {}) {
    if (!this.options.httpRequest)
      throw new Error("Discord Client was constructed without an httpRequest implementation.");
    const r = s ? `?${new URLSearchParams(s).toString()}` : "", a = {};
    typeof this.accessToken == "string" && this.accessToken.trim().length > 0 && (a.Authorization = `Bearer ${this.accessToken}`), i instanceof URLSearchParams && (a["Content-Type"] = "application/x-www-form-urlencoded");
    const l = await this.options.httpRequest(e, `${this.endpoint}${t}${r}`, {
      headers: a,
      body: i === void 0 ? void 0 : String(i)
    });
    let o = {};
    try {
      o = l.bodyText ? JSON.parse(l.bodyText) : {};
    } catch {
      o = {};
    }
    if (l.status < 200 || l.status >= 300) {
      const p = new Error(
        `Discord API request failed: ${l.status}`
      );
      throw p.body = o, p.status = l.status, p;
    }
    return o;
  }
  connect(e) {
    return this._connectPromise && this.clientId === e ? this._connectPromise : (this.clientId && this.clientId !== e && (this.destroy().catch(() => {
    }), this._connectPromise = void 0), this.transport.socket || (this._connectPromise = void 0), this._connectPromise = new Promise((t, i) => {
      this.clientId = e;
      let s = null;
      const r = () => {
        l(), t(this);
      }, a = (p) => {
        l(), i(p instanceof Error ? p : new Error("connection closed"));
      }, l = () => {
        clearTimeout(o), s && clearTimeout(s), this.off("connected", r), this.off("disconnected", a);
      }, o = setTimeout(() => {
        l(), i(new Error("RPC_CONNECTION_TIMEOUT"));
      }, Ze);
      this.on("connected", r), this.on("disconnected", a), this.transport.connect().then(() => {
        s = setTimeout(() => {
          this.transport.socket && this.request(h.GET_SELECTED_VOICE_CHANNEL).then(() => r()).catch(() => {
          });
        }, et);
      }).catch((p) => {
        l(), i(p);
      });
    }).catch((t) => {
      throw this._connectPromise = void 0, t;
    }), this._connectPromise);
  }
  async login(e) {
    if (await this.connect(e.clientId), !e.scopes)
      return this.emit("ready"), this;
    if (e.refreshToken) {
      const t = await this.refreshOAuthToken(e);
      t !== null ? (e.accessToken = t.access_token, e.refreshToken = t.refresh_token, this.accessToken = t.access_token, this.refreshToken = t.refresh_token) : (e.accessToken = void 0, e.refreshToken = void 0);
    }
    if (!e.accessToken || !e.refreshToken) {
      const t = await this.authorize(e);
      e.accessToken = t.access_token, e.refreshToken = t.refresh_token, this.accessToken = t.access_token, this.refreshToken = t.refresh_token;
    }
    return this.authenticate(e);
  }
  request(e, t, i) {
    return new Promise((s, r) => {
      if (!this.transport.socket) {
        r(new Error("connection closed"));
        return;
      }
      const a = oe(), l = setTimeout(() => {
        const o = this._expecting.get(a);
        o && (this._expecting.delete(a), o.reject(new Error(`Discord RPC request timed out: ${e}.`)));
      }, Xe);
      this._expecting.set(a, { resolve: s, reject: r, timeout: l });
      try {
        this.transport.send({ cmd: e, args: t, evt: i, nonce: a });
      } catch (o) {
        clearTimeout(l), this._expecting.delete(a), r(o);
      }
    });
  }
  _onRpcMessage(e) {
    if (e.cmd === h.DISPATCH && e.evt === E.READY) {
      e.data && typeof e.data == "object" && "user" in e.data && (this.user = e.data.user ?? null), this.emit("connected");
      return;
    }
    if (e.evt === "ERROR" && !e.nonce) {
      const t = e.data ?? {}, i = new Error(t.message ?? "RPC handshake failed");
      i.code = t.code, i.data = e.data, this.emit("disconnected", i);
      return;
    }
    if (e.nonce && this._expecting.has(e.nonce)) {
      const t = this._expecting.get(e.nonce);
      if (!t)
        return;
      if (e.evt === "ERROR") {
        const i = e.data ?? {}, s = new Error(i.message ?? "RPC error");
        s.code = i.code, s.data = e.data, t.timeout && clearTimeout(t.timeout), t.reject(s);
      } else
        t.timeout && clearTimeout(t.timeout), t.resolve(e.data);
      this._expecting.delete(e.nonce);
      return;
    }
    this.emit(e.evt ?? "message", e.data);
  }
  async authorize({ scopes: e, clientSecret: t, rpcToken: i, redirectUri: s, prompt: r } = { clientId: "" }) {
    let a = i;
    const l = it(), o = await nt(l);
    t && i === !0 && (a = (await this.fetch("POST", "/oauth2/token/rpc", {
      data: z({
        client_id: this.clientId || "",
        client_secret: t
      })
    })).rpc_token);
    const { code: p } = await this.request("AUTHORIZE", {
      scopes: e,
      client_id: this.clientId,
      prompt: r,
      rpc_token: a,
      code_challenge: o,
      code_challenge_method: "S256"
    });
    try {
      return await this.fetch("POST", "/oauth2/token", {
        data: z({
          client_id: this.clientId || "",
          client_secret: t,
          code: p,
          grant_type: "authorization_code",
          code_verifier: l,
          redirect_uri: s || ""
        })
      });
    } catch (f) {
      if (f instanceof Error && "status" in f && f.status === 401) {
        const S = "body" in f ? tt(f.body) : "";
        throw new Error(
          [
            "Authorization failed (401) while exchanging the Discord OAuth code.",
            "This widget authorizes directly from the client, so your Discord app must have Public Client enabled unless you are using a backend/client secret flow.",
            `Client ID: ${this.clientId || "(missing)"}. Redirect URI used: ${s || "(missing)"}.`,
            "Make sure that exact redirect is listed on the OAuth2 page and that the Public Client toggle is enabled for direct widget authorization.",
            S ? `Discord response: ${S}.` : ""
          ].filter(Boolean).join(" ")
        );
      }
      throw f;
    }
  }
  async authenticate(e) {
    try {
      const { application: t, user: i } = await this.request(
        "AUTHENTICATE",
        {
          access_token: e.accessToken
        }
      );
      return this.accessToken = e.accessToken, this.refreshToken = e.refreshToken, this.application = t, this.user = i, this.emit("ready"), this;
    } catch (t) {
      throw t instanceof Error && "code" in t && t.code === 401 ? new Error("Authentication failed. The provided access token is invalid or has expired.") : t;
    }
  }
  async refreshOAuthToken(e) {
    if (!this.options.httpRequest)
      return null;
    try {
      const t = await this.options.httpRequest("POST", `${this.endpoint}/oauth2/token`, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: z({
          client_id: e.clientId,
          client_secret: e.clientSecret,
          grant_type: "refresh_token",
          refresh_token: e.refreshToken || ""
        }).toString()
      });
      return t.status < 200 || t.status >= 300 ? null : JSON.parse(t.bodyText);
    } catch {
      return null;
    }
  }
  getGuild(e, t) {
    return this.request(h.GET_GUILD, { guild_id: e, timeout: t });
  }
  async getGuilds(e) {
    const { guilds: t } = await this.request(h.GET_GUILDS, { timeout: e });
    return t;
  }
  getChannel(e, t) {
    return this.request(h.GET_CHANNEL, { channel_id: e, timeout: t });
  }
  async getChannels(e, t) {
    const { channels: i } = await this.request(h.GET_CHANNELS, { guild_id: e, timeout: t });
    return i;
  }
  async getSelectedVoiceChannel() {
    return this.request(h.GET_SELECTED_VOICE_CHANNEL);
  }
  setCertifiedDevices(e) {
    return this.request(h.SET_CERTIFIED_DEVICES, {
      devices: e.map((t) => ({
        type: t.type,
        id: t.uuid,
        vendor: t.vendor,
        model: t.model,
        related: t.related,
        echo_cancellation: t.echoCancellation,
        noise_suppression: t.noiseSuppression,
        automatic_gain_control: t.automaticGainControl,
        hardware_mute: t.hardwareMute
      }))
    });
  }
  setPushToTalk(e) {
    return this.request(h.PUSH_TO_TALK, { active: e });
  }
  setUserVoiceSettings(e, t) {
    return this.request(h.SET_USER_VOICE_SETTINGS, {
      user_id: e,
      ...t
    });
  }
  selectVoiceChannel(e, { timeout: t, force: i = !1 } = {}) {
    return this.request(h.SELECT_VOICE_CHANNEL, { channel_id: e, timeout: t, force: i });
  }
  selectTextChannel(e, { timeout: t } = {}) {
    return this.request(h.SELECT_TEXT_CHANNEL, { channel_id: e, timeout: t });
  }
  getVoiceSettings() {
    return this.request(h.GET_VOICE_SETTINGS);
  }
  setVoiceSettings(e) {
    return this.request(h.SET_VOICE_SETTINGS, e);
  }
  captureShortcut(e) {
    const t = ee(E.CAPTURE_SHORTCUT_CHANGE), i = () => (this._subscriptions.delete(t), this.request(h.CAPTURE_SHORTCUT, { action: "STOP" }));
    return this._subscriptions.set(t, ({ shortcut: s }) => {
      e(s, i);
    }), this.request(h.CAPTURE_SHORTCUT, { action: "START" }).then(() => i);
  }
  setActivity(e = {}) {
    let t, i, s, r;
    if (e.startTimestamp || e.endTimestamp) {
      if (t = {
        start: e.startTimestamp,
        end: e.endTimestamp
      }, t.start instanceof Date && (t.start = Math.round(t.start.getTime())), t.end instanceof Date && (t.end = Math.round(t.end.getTime())), t.start > 2147483647e3)
        throw new RangeError("timestamps.start must fit into a unix timestamp");
      if (t.end > 2147483647e3)
        throw new RangeError("timestamps.end must fit into a unix timestamp");
    }
    return (e.largeImageKey || e.largeImageText || e.smallImageKey || e.smallImageText) && (i = {
      large_image: e.largeImageKey,
      large_text: e.largeImageText,
      small_image: e.smallImageKey,
      small_text: e.smallImageText
    }), (e.partySize || e.partyId || e.partyMax) && (s = { id: e.partyId }, (e.partySize || e.partyMax) && (s.size = [e.partySize, e.partyMax])), (e.matchSecret || e.joinSecret || e.spectateSecret) && (r = {
      match: e.matchSecret,
      join: e.joinSecret,
      spectate: e.spectateSecret
    }), this.request(h.SET_ACTIVITY, {
      pid: te(this.options, e),
      activity: {
        state: e.state,
        details: e.details,
        timestamps: t,
        assets: i,
        party: s,
        secrets: r,
        buttons: e.buttons,
        instance: !!e.instance
      }
    });
  }
  clearActivity() {
    return this.request(h.SET_ACTIVITY, { pid: te(this.options, {}) });
  }
  sendJoinInvite(e) {
    return this.request(h.SEND_ACTIVITY_JOIN_INVITE, {
      user_id: typeof e == "string" ? e : e.id
    });
  }
  sendJoinRequest(e) {
    return this.request(h.SEND_ACTIVITY_JOIN_REQUEST, {
      user_id: typeof e == "string" ? e : e.id
    });
  }
  toggleVideo() {
    return this.request(h.TOGGLE_VIDEO);
  }
  toggleScreenshare() {
    return this.request(h.TOGGLE_SCREENSHARE);
  }
  getSoundboardSounds() {
    return this.request(h.GET_SOUNDBOARD_SOUNDS);
  }
  playSoundboardSound(e, t) {
    return this.request(h.PLAY_SOUNDBOARD_SOUND, { guild_id: e, sound_id: t });
  }
  closeJoinRequest(e) {
    return this.request(h.CLOSE_ACTIVITY_JOIN_REQUEST, {
      user_id: typeof e == "string" ? e : e.id
    });
  }
  createLobby(e, t, i) {
    return this.request(h.CREATE_LOBBY, { type: e, capacity: t, metadata: i });
  }
  updateLobby(e, {
    type: t,
    owner: i,
    capacity: s,
    metadata: r
  } = {}) {
    return this.request(h.UPDATE_LOBBY, {
      id: typeof e == "string" ? e : e.id,
      type: t,
      owner_id: typeof i == "string" ? i : i?.id,
      capacity: s,
      metadata: r
    });
  }
  deleteLobby(e) {
    return this.request(h.DELETE_LOBBY, { id: typeof e == "string" ? e : e.id });
  }
  connectToLobby(e, t) {
    return this.request(h.CONNECT_TO_LOBBY, { id: e, secret: t });
  }
  sendToLobby(e, t) {
    return this.request(h.SEND_TO_LOBBY, { id: typeof e == "string" ? e : e.id, data: t });
  }
  disconnectFromLobby(e) {
    return this.request(h.DISCONNECT_FROM_LOBBY, { id: typeof e == "string" ? e : e.id });
  }
  updateLobbyMember(e, t, i) {
    return this.request(h.UPDATE_LOBBY_MEMBER, {
      lobby_id: typeof e == "string" ? e : e.id,
      user_id: typeof t == "string" ? t : t.id,
      metadata: i
    });
  }
  getRelationships() {
    const e = Object.keys(Qe);
    return this.request(
      h.GET_RELATIONSHIPS
    ).then((t) => t.relationships.map((i) => ({
      ...i,
      type: e[i.type]
    })));
  }
  async subscribe(e, t) {
    const i = ee(e, t);
    let s = this.rpcSubscriptions.get(i);
    s || (s = {
      event: e,
      args: t,
      count: 0,
      ready: this.request(h.SUBSCRIBE, t, e)
    }, this.rpcSubscriptions.set(i, s)), s.count += 1;
    try {
      await s.ready;
    } catch (a) {
      throw this.rpcSubscriptions.get(i) === s && this.rpcSubscriptions.delete(i), a;
    }
    let r = !0;
    return {
      unsubscribe: async () => {
        if (!r)
          return;
        r = !1;
        const a = this.rpcSubscriptions.get(i);
        a === s && (a.count = Math.max(0, a.count - 1), !(a.count > 0) && (this.rpcSubscriptions.delete(i), await a.ready.catch(() => {
        }), await this.request(h.UNSUBSCRIBE, a.args, a.event).catch(() => {
        })));
      }
    };
  }
  isAuthenticated() {
    return !!(this.accessToken && this.application && this.user);
  }
  async destroy() {
    const e = new Error("Discord RPC client was closed.");
    for (const t of this._expecting.values())
      t.timeout && clearTimeout(t.timeout), t.reject(e);
    this._expecting.clear(), this._subscriptions.clear(), this.rpcSubscriptions.clear(), this._connectPromise = void 0, await this.transport.close();
  }
}
const ie = "http://localhost", rt = ["rpc", "rpc.voice.read", "rpc.voice.write"], at = ["discord-ipc", "discord-canary-ipc", "discord-ptb-ipc"], ot = 1e3, ct = 500, lt = 3e3, ht = 5e3, dt = 3e4, ut = 750, pt = 2500, ft = 3;
let U = null, P = null;
const y = (n) => !!n && typeof n == "object", g = (n) => typeof n == "string" ? n.trim() : "", I = (n) => n === !0, Et = (n) => n.startsWith("a_") ? "gif" : "png", ne = (n, e) => {
  const t = g(e);
  if (t)
    return `https://cdn.discordapp.com/${n}/${t}.${Et(t)}?size=128`;
}, mt = () => {
  const n = [];
  for (const e of at)
    for (let t = 0; t < 10; t += 1)
      n.push(`\\\\.\\pipe\\${e}-${t}`, `/tmp/${e}-${t}`);
  return n;
};
let gt = class extends Ue {
  constructor() {
    super(...arguments), this.state = ke({
      message: "Waiting for Discord authorization.",
      authenticated: !1,
      participants: [],
      isLoading: !1,
      authorizationRequired: !1,
      retryAvailable: !1,
      hideableDisconnect: !1,
      clientId: ""
    }), this.client = null, this.clientListenerCleanups = [], this.subscriptions = [], this.reconnectTimer = null, this.speakingWatchdog = null, this.voicePollTimer = null, this.reconnectAttempts = 0, this.runId = 0, this.selectedChannelId = "", this.liveSpeaking = /* @__PURE__ */ new Map(), this.voiceStateFailureStreak = 0, this.voiceStateRefreshInFlight = null, this.voiceStateRefreshQueued = !1, this.participantsById = /* @__PURE__ */ new Map(), this.participantOrder = [], this.avatarDataUrls = /* @__PURE__ */ new Map(), this.avatarFetchesInFlight = /* @__PURE__ */ new Set();
  }
  afterRender() {
    const e = this.state().participants;
    this.participantsById.clear(), this.participantOrder = e.map((t) => t.id);
    for (const t of e)
      this.participantsById.set(t.id, t), this.patchParticipantSpeaking(
        t.id,
        this.liveSpeaking.get(t.id)?.speaking ?? t.speaking
      );
  }
  onInit() {
    this.state.update((e) => ({ ...e, clientId: this.clientId() })), this.on("click", "#login-btn", () => {
      if (!this.state().isLoading) {
        if (this.state().authorizationRequired) {
          this.authorize();
          return;
        }
        this.syncSession("Connecting to Discord...");
      }
    }), this.on("click", "[data-participant-id]", (e) => {
      const t = (e.dataset.participantId ?? "").trim();
      !t || this.state().isLoading || this.toggleParticipantMute(t);
    }), this.initialize();
  }
  onUpdate(e) {
    const t = this.clientId();
    t !== this.state().clientId && (this.invalidateRun(), this.stopSpeakingWatchdog(), this.stopVoicePolling(), this.cancelReconnect(), this.liveSpeaking.clear(), this.voiceStateFailureStreak = 0, this.destroyClient(), this.patchState({
      clientId: t,
      authenticated: !1,
      participants: [],
      authorizationRequired: !1,
      retryAvailable: !1,
      hideableDisconnect: !1,
      message: t ? "Client changed. Reconnecting to Discord." : "Set a Discord client ID to begin authorization.",
      isLoading: !1
    }), this.syncSession("Connecting to Discord..."));
  }
  onDestroy() {
    this.invalidateRun(), this.stopSpeakingWatchdog(), this.stopVoicePolling(), this.cancelReconnect(), this.liveSpeaking.clear(), this.voiceStateFailureStreak = 0, this.destroyClient();
  }
  async initialize() {
    await this.syncSession("Connecting to Discord...");
  }
  async syncSession(e) {
    const t = this.state().clientId;
    if (!t) {
      this.patchState({
        message: "Set a Discord client ID to begin authorization.",
        authenticated: !1,
        participants: [],
        authorizationRequired: !1,
        retryAvailable: !1,
        hideableDisconnect: !1,
        isLoading: !1
      });
      return;
    }
    const i = this.beginRun();
    this.setBusy(!0, e), this.cancelReconnect();
    try {
      const s = await this.ensureConnected(t);
      if (!this.isCurrentRun(i)) return;
      const r = await this.readStoredToken(t);
      if (s.isAuthenticated()) {
        await this.handleAuthenticated(s);
        return;
      }
      if (!r?.accessToken) {
        this.requireAuthorization("Waiting for Discord authorization.");
        return;
      }
      if (await this.restoreStoredSession(s, r)) {
        if (!this.isCurrentRun(i)) return;
        await this.handleAuthenticated(s);
      }
    } catch (s) {
      if (!this.isCurrentRun(i)) return;
      const r = await this.isDiscordRunning();
      this.disconnect(
        s,
        r ? "Could not connect to Discord." : "Discord is not running.",
        r
      );
    } finally {
      this.isCurrentRun(i) && this.setBusy(!1);
    }
  }
  async authorize() {
    const e = this.state().clientId, t = this.redirectUri();
    if (!e) {
      this.patchState({
        message: "Set a Discord client ID to begin authorization.",
        isLoading: !1,
        authorizationRequired: !1
      });
      return;
    }
    const i = this.beginRun();
    this.setBusy(!0, "Awaiting authorization in Discord client..."), this.cancelReconnect();
    try {
      const s = await this.ensureConnected(e);
      if (!this.isCurrentRun(i) || (await s.login({
        clientId: e,
        redirectUri: t,
        scopes: [...rt],
        prompt: "consent"
      }), !this.isCurrentRun(i))) return;
      await this.persistClientTokens(e, s), await this.handleAuthenticated(s);
    } catch (s) {
      if (!this.isCurrentRun(i)) return;
      this.shouldInvalidateToken(s) && await this.clearStoredToken(e), this.requireAuthorization(this.formatError(s, "Discord authorization failed."));
    } finally {
      this.isCurrentRun(i) && this.setBusy(!1);
    }
  }
  async ensureConnected(e) {
    if (this.client?.clientId === e)
      return await this.client.connect(e), this.client;
    await this.destroyClient();
    const t = new st({
      httpRequest: (i, s, r) => this.network.request(s, { method: i, ...r })
    });
    this.client = t, this.selectedChannelId = "", this.bindClient(t);
    try {
      return await t.connect(e), t;
    } catch (i) {
      throw await this.destroyClient(), i;
    }
  }
  bindClient(e) {
    this.unbindClientListeners();
    const t = (f) => {
      this.client === e && (this.selectedChannelId = "", this.stopSpeakingWatchdog(), this.stopVoicePolling(), this.clearSubscriptions(!1), this.disconnect(f, "Lost connection to Discord.", !0));
    }, i = () => {
      this.client !== e || !this.state().authenticated || this.refreshVoiceState();
    }, s = (f) => {
      i();
    }, r = () => i(), a = () => i(), l = () => i(), o = (f) => {
      this.applySpeaking(this.extractUserId(f), !0);
    }, p = (f) => {
      this.applySpeaking(this.extractUserId(f), !1);
    };
    e.on("disconnected", t), e.on(E.VOICE_CHANNEL_SELECT, s), e.on(E.VOICE_STATE_CREATE, r), e.on(E.VOICE_STATE_UPDATE, a), e.on(E.VOICE_STATE_DELETE, l), e.on(E.SPEAKING_START, o), e.on(E.SPEAKING_STOP, p), this.clientListenerCleanups = [
      () => e.off("disconnected", t),
      () => e.off(E.VOICE_CHANNEL_SELECT, s),
      () => e.off(E.VOICE_STATE_CREATE, r),
      () => e.off(E.VOICE_STATE_UPDATE, a),
      () => e.off(E.VOICE_STATE_DELETE, l),
      () => e.off(E.SPEAKING_START, o),
      () => e.off(E.SPEAKING_STOP, p)
    ];
  }
  unbindClientListeners() {
    for (const e of this.clientListenerCleanups)
      e();
    this.clientListenerCleanups = [];
  }
  async restoreStoredSession(e, t) {
    const i = this.state().clientId;
    if (!i)
      return !1;
    try {
      return await e.authenticate({
        clientId: i,
        accessToken: t.accessToken,
        refreshToken: t.refreshToken
      }), await this.persistClientTokens(i, e), !0;
    } catch (s) {
      if (!this.shouldInvalidateToken(s))
        return this.disconnect(s, "Could not restore session.", !0), !1;
    }
    if (t.refreshToken)
      try {
        const s = await e.refreshOAuthToken({
          clientId: i,
          refreshToken: t.refreshToken
        });
        if (s?.access_token) {
          const r = s.refresh_token ?? t.refreshToken;
          return await e.authenticate({
            clientId: i,
            accessToken: s.access_token,
            refreshToken: r
          }), await this.persistToken(i, {
            accessToken: s.access_token,
            refreshToken: r
          }), !0;
        }
      } catch {
      }
    return await this.clearStoredToken(i), this.requireAuthorization("Saved authorization expired. Please authorize again."), !1;
  }
  async handleAuthenticated(e) {
    this.reconnectAttempts = 0, this.voiceStateFailureStreak = 0, this.cancelReconnect(), this.patchState({
      authenticated: !0,
      authorizationRequired: !1,
      retryAvailable: !1,
      hideableDisconnect: !1,
      message: "Loading voice state..."
    }), await this.refreshVoiceState(), await this.subscribeToVoiceEvents(), this.startSpeakingWatchdog(), this.startVoicePolling();
  }
  async subscribeToVoiceEvents() {
    const e = this.client;
    if (!e || (await this.clearSubscriptions(), this.subscriptions.push(
      await e.subscribe(E.VOICE_CHANNEL_SELECT)
    ), !this.selectedChannelId))
      return;
    const t = { channel_id: this.selectedChannelId };
    for (const i of [
      E.VOICE_STATE_CREATE,
      E.VOICE_STATE_UPDATE,
      E.VOICE_STATE_DELETE,
      E.SPEAKING_START,
      E.SPEAKING_STOP
    ])
      this.subscriptions.push(await e.subscribe(i, t));
  }
  async clearSubscriptions(e = !0) {
    const t = this.subscriptions.splice(0, this.subscriptions.length);
    e && await Promise.all(
      t.map((i) => i.unsubscribe().catch(() => {
      }))
    );
  }
  async refreshVoiceState() {
    return this.voiceStateRefreshInFlight ? (this.voiceStateRefreshQueued = !0, this.voiceStateRefreshInFlight) : (this.voiceStateRefreshInFlight = this.performVoiceStateRefresh().finally(() => {
      this.voiceStateRefreshInFlight = null, this.voiceStateRefreshQueued && (this.voiceStateRefreshQueued = !1, this.refreshVoiceState());
    }), this.voiceStateRefreshInFlight);
  }
  async performVoiceStateRefresh() {
    const e = this.client;
    if (!e)
      return;
    let t = null;
    try {
      t = await e.getSelectedVoiceChannel();
    } catch (o) {
      if (this.client !== e || (this.voiceStateFailureStreak += 1, this.voiceStateFailureStreak < ft))
        return;
      this.disconnect(o, "Failed to read the current voice channel.", !0);
      return;
    }
    if (this.voiceStateFailureStreak = 0, this.client !== e)
      return;
    const i = g(t?.id);
    i !== this.selectedChannelId && (this.selectedChannelId = i, await this.subscribeToVoiceEvents());
    const s = Date.now(), r = Array.isArray(t?.voice_states) ? t.voice_states.map((o) => this.normalizeParticipant(o, this.participantsById.get(g(y(o?.user) ? o.user.id : void 0)), s, t)).filter((o) => !!o).sort((o, p) => this.participantName(o).localeCompare(this.participantName(p))) : [], a = r.some((o) => o.isSelf) ? r : [], l = new Set(a.map((o) => o.id));
    for (const o of this.liveSpeaking.keys())
      l.has(o) || this.liveSpeaking.delete(o);
    this.participantsById.clear();
    for (const o of a)
      this.participantsById.set(o.id, o);
    this.participantOrder = a.map((o) => o.id), this.patchState({
      authenticated: !0,
      authorizationRequired: !1,
      retryAvailable: !1,
      hideableDisconnect: !1,
      participants: a,
      message: a.length > 0 ? "" : "No active voice call or channel found."
    });
  }
  normalizeParticipant(e, t, i, s) {
    const r = y(e.user) ? e.user : y(e.member) && y(e.member.user) ? e.member.user : null, a = g(r?.id);
    if (!a)
      return null;
    const l = y(e.member) ? e.member : null, o = y(e.voice_state) ? e.voice_state : null, p = g(e.nick || l?.nick || (y(o?.member) ? o.member.nick : void 0)) || void 0, f = g(r?.global_name) || g(r?.username) || "?", S = g(
      o?.guild_id || l?.guild_id || e.guild_id || s?.guild_id
    ), T = g(
      l?.avatar || e.guild_avatar || e.avatar || (y(o?.member) ? o.member.avatar : void 0)
    ), R = g(r?.avatar), k = this.liveSpeaking.get(a), v = typeof e.speaking == "boolean" ? e.speaking : k?.speaking ?? t?.speaking ?? !1, O = v ? k?.lastSpokeAt ?? t?.lastSpokeAt ?? i : k?.lastSpokeAt ?? t?.lastSpokeAt ?? 0;
    return this.liveSpeaking.set(a, { speaking: v, lastSpokeAt: O }), {
      id: a,
      username: f,
      nick: p,
      mute: {
        user: I(e.mute),
        server: I(o?.mute) || I(e.server_mute),
        self: I(o?.self_mute) || I(e.self_mute)
      },
      deaf: {
        server: I(o?.deaf) || I(e.server_deaf),
        self: I(o?.self_deaf) || I(e.self_deaf)
      },
      speaking: v,
      isSelf: a === this.currentUserId(),
      serverAvatar: S && T ? ne(`guilds/${S}/users/${a}/avatars`, T) : void 0,
      avatar: R ? ne(`avatars/${a}`, R) : void 0,
      lastSpokeAt: O
    };
  }
  applySpeaking(e, t) {
    if (!e)
      return;
    const i = this.participantsById.get(e), s = this.liveSpeaking.get(e);
    if (!i || s?.speaking === t)
      return;
    const r = t ? Date.now() : s?.lastSpokeAt ?? i.lastSpokeAt;
    this.liveSpeaking.set(e, { speaking: t, lastSpokeAt: r }), this.patchParticipantSpeaking(e, t);
  }
  // Speaking toggles fire far more often than anything else here (multiple
  // times/sec with several simultaneous speakers) -- this stays a direct
  // fire-and-forget DOM-proxy write instead of going through the
  // `participants` signal/template, so it doesn't force a full grid
  // re-render on every flicker. liveSpeaking (not this write) is what a
  // future real render reads to get the correct initial class -- see
  // normalizeParticipant().
  patchParticipantSpeaking(e, t) {
    this.dom.query(`[data-participant-id="${e}"] .avatar`).toggleClass("speaking", t);
  }
  async toggleParticipantMute(e) {
    const t = this.client, i = this.participantsById.get(e);
    if (!(!t || !i))
      try {
        await t.setUserVoiceSettings(e, { mute: !i.mute.user }), await this.refreshVoiceState();
      } catch (s) {
        console.warn("[discord-ipc] Failed to update voice settings.", s);
      }
  }
  startSpeakingWatchdog() {
    this.speakingWatchdog || (this.speakingWatchdog = setInterval(() => {
      const e = Date.now();
      for (const [t, i] of this.liveSpeaking)
        !i.speaking || e - i.lastSpokeAt <= ot || (this.liveSpeaking.set(t, {
          speaking: !1,
          lastSpokeAt: i.lastSpokeAt
        }), this.patchParticipantSpeaking(t, !1));
    }, ct));
  }
  stopSpeakingWatchdog() {
    this.speakingWatchdog && (clearInterval(this.speakingWatchdog), this.speakingWatchdog = null);
  }
  startVoicePolling() {
    this.voicePollTimer || (this.voicePollTimer = setInterval(() => {
      !this.state().authenticated || this.state().authorizationRequired || this.refreshVoiceState();
    }, lt));
  }
  stopVoicePolling() {
    this.voicePollTimer && (clearInterval(this.voicePollTimer), this.voicePollTimer = null);
  }
  disconnect(e, t, i) {
    this.reconnectAttempts += 1, this.voiceStateFailureStreak = 0, this.stopSpeakingWatchdog(), this.stopVoicePolling(), this.liveSpeaking.clear(), this.patchState({
      authenticated: !1,
      participants: [],
      authorizationRequired: !1,
      retryAvailable: !0,
      hideableDisconnect: i,
      message: this.formatError(e, t)
    }), this.scheduleReconnect();
  }
  requireAuthorization(e) {
    this.stopSpeakingWatchdog(), this.stopVoicePolling(), this.liveSpeaking.clear(), this.patchState({
      authenticated: !1,
      participants: [],
      authorizationRequired: !0,
      retryAvailable: !1,
      hideableDisconnect: !1,
      isLoading: !1,
      message: e
    });
  }
  scheduleReconnect() {
    if (this.reconnectTimer || !this.state().clientId || this.state().authorizationRequired)
      return;
    const e = this.runId, i = Math.min(
      ht * 2 ** Math.min(Math.max(0, this.reconnectAttempts - 1), 4),
      dt
    ) + Math.round(Math.random() * ut);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null, !(e !== this.runId || this.state().authenticated || this.state().authorizationRequired) && this.syncSession("Reconnecting to Discord...");
    }, i);
  }
  cancelReconnect() {
    this.reconnectTimer && (clearTimeout(this.reconnectTimer), this.reconnectTimer = null);
  }
  async destroyClient() {
    const e = this.client;
    this.client = null, this.selectedChannelId = "", this.unbindClientListeners(), await this.clearSubscriptions(), e && await e.destroy();
  }
  currentUserId() {
    const e = this.client?.user;
    return y(e) ? g(e.id) : "";
  }
  extractUserId(e) {
    return e ? g(e.user_id) ? g(e.user_id) : y(e.user) ? g(e.user.id) : "" : "";
  }
  shadowsEnabled() {
    return !!this.configValue("shadow", !1);
  }
  alignmentClass() {
    const e = this.configValue("alignment", "top-left");
    return typeof e == "string" && e.length > 0 ? e : "top-left";
  }
  participantGridSize() {
    const e = String(this.configValue("participantSize", "default")).trim().toLowerCase();
    return e.startsWith("small") ? 1 : e.startsWith("large") ? 3 : e.startsWith("xl") ? 4 : e.startsWith("xxxl") ? 6 : e.startsWith("xxl") ? 5 : 2;
  }
  showWidget() {
    return !this.shouldAutoHide();
  }
  showNames() {
    return !!this.configValue("showNames", !0);
  }
  participantClasses(e) {
    const t = [];
    return e.isSelf && t.push("self"), this.hasStatusIcon(e) && t.push("muted"), t.join(" ");
  }
  participantAvatarUrl(e) {
    const t = e.serverAvatar || e.avatar || "";
    if (!t)
      return "";
    const i = this.avatarDataUrls.get(t);
    return i || (this.fetchAvatarDataUrl(t), "");
  }
  fetchAvatarDataUrl(e) {
    this.avatarFetchesInFlight.has(e) || !this.permissions.has("network") || (this.avatarFetchesInFlight.add(e), this.network.fetchAsDataUrl(e).then((t) => {
      this.avatarDataUrls.set(e, t), this.avatarFetchesInFlight.delete(e), this.state.update((i) => ({ ...i }));
    }).catch(() => {
      this.avatarFetchesInFlight.delete(e);
    }));
  }
  participantInitials(e) {
    return this.initials(e.username);
  }
  participantName(e) {
    return e.nick || e.username;
  }
  hasStatusIcon(e) {
    return e.deaf.self || e.deaf.server || e.mute.self || e.mute.server || e.mute.user;
  }
  participantIsDeafened(e) {
    return e.deaf.self || e.deaf.server;
  }
  patchState(e) {
    this.state.update((t) => {
      for (const [i, s] of Object.entries(e))
        if (t[i] !== s)
          return { ...t, ...e };
      return t;
    });
  }
  setBusy(e, t) {
    this.state.update((i) => {
      const s = t ?? i.message;
      return i.isLoading === e && i.message === s ? i : {
        ...i,
        isLoading: e,
        message: s
      };
    });
  }
  beginRun() {
    return this.runId += 1, this.runId;
  }
  invalidateRun() {
    this.runId += 1, this.setBusy(!1);
  }
  isCurrentRun(e) {
    return this.runId === e;
  }
  configValue(e, t) {
    return this.config[e] ?? t;
  }
  clientId() {
    return String(this.configValue("clientId", "")).trim();
  }
  redirectUri() {
    return String(this.configValue("redirectUri", ie)).trim() || ie;
  }
  hasClientId() {
    return this.state().clientId.length > 0;
  }
  shouldAutoHide() {
    if (!this.configValue("autoHide", !1) || !this.hasClientId())
      return !1;
    const e = this.state();
    return e.authorizationRequired || e.retryAvailable && !e.hideableDisconnect ? !1 : this.state().participants.length === 0;
  }
  async readStoredToken(e) {
    const t = await this.storage.get(this.tokenStorageKey(e));
    if (!t)
      return null;
    try {
      const i = JSON.parse(t), s = g(i.accessToken), r = g(i.refreshToken) || void 0;
      return s ? { accessToken: s, refreshToken: r } : null;
    } catch {
      return null;
    }
  }
  async persistClientTokens(e, t) {
    const i = g(t.accessToken);
    if (!i)
      return;
    const s = (await this.readStoredToken(e))?.refreshToken;
    await this.persistToken(e, {
      accessToken: i,
      refreshToken: g(t.refreshToken) || s
    });
  }
  async persistToken(e, t) {
    await this.storage.set(this.tokenStorageKey(e), JSON.stringify(t));
  }
  async clearStoredToken(e) {
    await this.storage.remove(this.tokenStorageKey(e));
  }
  tokenStorageKey(e) {
    return `token:${e}`;
  }
  shouldInvalidateToken(e) {
    if (!(e instanceof Error))
      return !1;
    const t = e.message.toLowerCase();
    return t.includes("invalid access token") || t.includes("invalid oauth2 access token") || t.includes("authentication failed") || t.includes("invalid_grant") || t.includes("401");
  }
  async isDiscordRunning() {
    return U && U.expiresAt > Date.now() ? U.running : P || (P = Promise.all(
      mt().map((e) => re(e).catch(() => !1))
    ).then((e) => {
      const t = e.some(Boolean);
      return U = {
        running: t,
        expiresAt: Date.now() + pt
      }, t;
    }).finally(() => {
      P = null;
    }), P);
  }
  formatError(e, t) {
    return e instanceof Error ? e.message.includes("RPC_CONNECTION_TIMEOUT") ? "Connection to Discord timed out." : e.message.includes("endpoint is not available") ? "Discord is not running, or IPC access is unavailable." : e.message.toLowerCase().includes("invalid client") ? "Discord rejected the Client ID. Check that it is a valid Discord application Client ID." : e.message.toLowerCase().includes("rpc request timed out") ? `${e.message} Discord may be busy, disconnected, or refusing this application.` : e.message.includes("Could not connect") ? "Could not connect to the Discord client." : e.message : t;
  }
  initials(e) {
    const t = e.split(/\s+/).map((i) => i.trim()).filter(Boolean);
    return t.length === 0 ? "?" : t.slice(0, 2).map((i) => i[0]?.toUpperCase() ?? "").join("") || "?";
  }
};
const u = (n, e) => e in n ? n : globalThis, Tt = [
  { type: "if", source: "showWidget()", run: (n) => u(n, "showWidget").showWidget(), children: [
    { type: "text", value: `
  <div class="discord-ipc-wrapper ` },
    { type: "if", source: "shadowsEnabled()", run: (n) => u(n, "shadowsEnabled").shadowsEnabled(), children: [
      { type: "text", value: "shadows" }
    ] },
    { type: "text", value: `">
    <div class="discord-ipc align-` },
    { type: "expr", source: "alignmentClass()", run: (n) => u(n, "alignmentClass").alignmentClass() },
    { type: "text", value: `">
      ` },
    { type: "if", source: "state().participants.length > 0", run: (n) => u(n, "state").state().participants.length > 0, children: [
      { type: "text", value: `
        <div class="participants-view">
          <div class="participants">
            ` },
      { type: "each", source: "state().participants", run: (n) => u(n, "state").state().participants, children: [
        { type: "text", value: `
              <div
                class="participant ` },
        { type: "expr", source: "participantClasses(this)", run: (n) => u(n, "participantClasses").participantClasses(n.__item) },
        { type: "text", value: `"
                data-participant-id="` },
        { type: "expr", source: "this.id", run: (n) => n.__item.id },
        { type: "text", value: `"
                style="--participant-size: ` },
        { type: "expr", source: "participantGridSize()", run: (n) => u(n, "participantGridSize").participantGridSize() },
        { type: "text", value: `;"
              >
                <div class="avatar ` },
        { type: "if", source: "this.speaking", run: (n) => n.__item.speaking, children: [
          { type: "text", value: "speaking" }
        ] },
        { type: "text", value: `">
                  <img
                    class="avatar-image ` },
        { type: "if", source: "!participantAvatarUrl(this)", run: (n) => !u(n, "participantAvatarUrl").participantAvatarUrl(n.__item), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: `"
                    src="` },
        { type: "expr", source: "participantAvatarUrl(this)", run: (n) => u(n, "participantAvatarUrl").participantAvatarUrl(n.__item) },
        { type: "text", value: `"
                    alt="` },
        { type: "expr", source: "this.username", run: (n) => n.__item.username },
        { type: "text", value: `"
                    loading="lazy"
                    decoding="async"
                  />
                  <div class="avatar-fallback ` },
        { type: "if", source: "participantAvatarUrl(this)", run: (n) => u(n, "participantAvatarUrl").participantAvatarUrl(n.__item), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: '">' },
        { type: "expr", source: "participantInitials(this)", run: (n) => u(n, "participantInitials").participantInitials(n.__item) },
        { type: "text", value: `</div>
                  <div class="mute">
                    <img class="mute-icon mute-icon-deafened invert ` },
        { type: "if", source: "!participantIsDeafened(this)", run: (n) => !u(n, "participantIsDeafened").participantIsDeafened(n.__item), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: '" src="' },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/deafened.png" alt="Deafened" />
                    <img class="mute-icon mute-icon-selfmuted invert ` },
        { type: "if", source: "!(this.mute.self && !participantIsDeafened(this))", run: (n) => !(n.__item.mute.self && !u(n, "participantIsDeafened").participantIsDeafened(n.__item)), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: '" src="' },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/mic-selfmuted.png" alt="Self muted" />
                    <img class="mute-icon mute-icon-servermuted ` },
        { type: "if", source: "!(this.mute.server && !this.mute.self && !participantIsDeafened(this))", run: (n) => !(n.__item.mute.server && !n.__item.mute.self && !u(n, "participantIsDeafened").participantIsDeafened(n.__item)), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: '" src="' },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/mic-servermuted.png" alt="Server muted" />
                    <img class="mute-icon mute-icon-usermuted invert ` },
        { type: "if", source: "!(this.mute.user && !this.mute.self && !this.mute.server && !participantIsDeafened(this))", run: (n) => !(n.__item.mute.user && !n.__item.mute.self && !n.__item.mute.server && !u(n, "participantIsDeafened").participantIsDeafened(n.__item)), children: [
          { type: "text", value: "hidden" }
        ] },
        { type: "text", value: '" src="' },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/mic-muted.png" alt="Muted" />
                  </div>
                </div>
                ` },
        { type: "if", source: "showNames()", run: (n) => u(n, "showNames").showNames(), children: [
          { type: "text", value: `
                  <div class="name-wrapper">
                    <div class="name">` },
          { type: "expr", source: "participantName(this)", run: (n) => u(n, "participantName").participantName(n.__item) },
          { type: "text", value: `</div>
                  </div>
                ` }
        ] },
        { type: "text", value: `
              </div>
            ` }
      ] },
      { type: "text", value: `
          </div>
        </div>
      ` }
    ] },
    { type: "text", value: `

      ` },
    { type: "if", source: "state().participants.length === 0", run: (n) => u(n, "state").state().participants.length === 0, children: [
      { type: "text", value: `
        <div class="disconnected-view">
          <div class="icon">
            ` },
      { type: "if", source: "state().isLoading", run: (n) => u(n, "state").state().isLoading, children: [
        { type: "text", value: `
              <img src="` },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/loader.gif" alt="Loading" />
            ` }
      ] },
      { type: "text", value: `
            ` },
      { type: "if", source: "!state().isLoading", run: (n) => !u(n, "state").state().isLoading, children: [
        { type: "text", value: `
              <img src="` },
        { type: "text", value: "{{ASSETS}}" },
        { type: "text", value: `/img/discord.png" class="invert" alt="Discord" />
            ` }
      ] },
      { type: "text", value: `
          </div>
          <div class="message">
            ` },
      { type: "if", source: "hasClientId()", run: (n) => u(n, "hasClientId").hasClientId(), children: [
        { type: "text", value: `
              ` },
        { type: "expr", source: "state().message", run: (n) => u(n, "state").state().message },
        { type: "text", value: `
            ` }
      ] },
      { type: "text", value: `
            ` },
      { type: "if", source: "!hasClientId()", run: (n) => !u(n, "hasClientId").hasClientId(), children: [
        { type: "text", value: `
              No Discord Client ID provided. Please set a valid Client ID in the widget settings to use the Discord IPC widget.
            ` }
      ] },
      { type: "text", value: `
          </div>
          ` },
      { type: "if", source: "hasClientId() && !state().isLoading && (state().authorizationRequired || state().retryAvailable)", run: (n) => u(n, "hasClientId").hasClientId() && !u(n, "state").state().isLoading && (u(n, "state").state().authorizationRequired || u(n, "state").state().retryAvailable), children: [
        { type: "text", value: `
            <button id="login-btn" type="button" class="connect-button">
              ` },
        { type: "if", source: "state().authorizationRequired", run: (n) => u(n, "state").state().authorizationRequired, children: [
          { type: "text", value: "Authorize Discord" }
        ] },
        { type: "text", value: `
              ` },
        { type: "if", source: "!state().authorizationRequired", run: (n) => !u(n, "state").state().authorizationRequired, children: [
          { type: "text", value: "Try Again" }
        ] },
        { type: "text", value: `
            </button>
          ` }
      ] },
      { type: "text", value: `
        </div>
      ` }
    ] },
    { type: "text", value: `
    </div>
  </div>
` }
  ] },
  { type: "text", value: `
` }
], St = "img.invert{--filters: invert(100%)}.hidden{display:none}.discord-ipc-wrapper{display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;container-type:size}.discord-ipc-wrapper.shadows{filter:drop-shadow(-1px 1px 1px #000000)}.discord-ipc{display:flex;width:100%;height:100%;flex-direction:column}.participants-view{width:100%;height:100%;min-width:0;min-height:0;container-type:size}.participants{display:flex;flex-direction:row;flex-wrap:wrap;align-items:flex-start;align-content:flex-start;justify-content:flex-start;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;gap:clamp(2px,.5em,8px)}.align-top-center .participants,.align-center-center .participants,.align-bottom-center .participants{justify-content:center}.align-top-right .participants,.align-center-right .participants,.align-bottom-right .participants{justify-content:flex-end}.align-center-left .participants,.align-center-center .participants,.align-center-right .participants{align-items:center;align-content:center}.align-bottom-left .participants,.align-bottom-center .participants,.align-bottom-right .participants{align-items:flex-end;align-content:flex-end}.participant{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;flex:0 0 calc(var(--cell-width, 60px) * var(--participant-size));width:calc(var(--cell-width, 60px) * var(--participant-size));height:calc(var(--cell-width, 60px) * var(--participant-size));min-width:0;min-height:0;overflow:hidden;aspect-ratio:1/1;transform:scale(.7);opacity:0;animation:popIn var(--transition) forwards;animation-delay:var(--animation-delay)}.participant.muted .avatar>img{filter:grayscale(100%) brightness(50%)}.participant.muted .avatar .mute{opacity:1;visibility:visible}.avatar{position:relative;width:min(75%,75cqh);height:auto;aspect-ratio:1/1;max-width:75%;max-height:75%;flex:0 0 auto;background:#ffffff1f;border:max(.15em,5px) solid transparent;border-radius:.25em;transition:border-color var(--transition)}.avatar>img{width:100%;height:100%;object-fit:cover;display:block;border-radius:.25em;transition:filter var(--transition)}.avatar.speaking{border-color:#70e070}.avatar-fallback{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:.7em;font-weight:700;letter-spacing:.04em;color:#ffffffe6}.mute{display:flex;position:absolute;inset:0;font-size:max(1em,var(--host-width) / 15);justify-content:center;align-items:center;gap:.2em;opacity:0;visibility:hidden;transition:opacity var(--transition),visibility var(--transition)}.mute img{width:30%;max-width:100%;filter:var(--filters) drop-shadow(1px 1px .25em rgba(0,0,0,.5))}.name-wrapper{width:100%;max-height:25%;font-size:clamp(8px,4.5cqw,22px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 .15em}.name{display:block;padding:0 .25em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center}.disconnected-view{width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:.65em;padding:.75em;box-sizing:border-box}.icon img{width:3em;filter:var(--filters)}.message{text-transform:uppercase;line-height:1.3}.connect-button{border:0;border-radius:.35em;padding:.35em .6em;background:#ffffff2e;color:inherit;font-size:1.2em;text-transform:uppercase;transition:opacity var(--transition)}@keyframes popIn{0%{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}", de = Ve(gt, { template: Tt, styles: St }), yt = de, vt = { DisplayDuckWidget: de, Widget: yt };
export {
  de as DisplayDuckWidget,
  yt as Widget,
  vt as default
};
