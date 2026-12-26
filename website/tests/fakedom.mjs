// A tiny stand-in for the browser DOM, enough to run the static pages' inline
// scripts under node:vm in tests (no jsdom in this project). Not a test file
// itself (npm test runs tests/*.test.mjs only).

export class El {
  constructor(doc, tag = "div", id = "") {
    this.doc = doc;
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.attrs = {};
    this.childNodes = [];
    this.style = {};
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.className = "";
    this.listeners = {};
    const cls = new Set();
    this.classList = {
      add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c),
      toggle: (c, on) => { if (on === undefined ? !cls.has(c) : on) cls.add(c); else cls.delete(c); return cls.has(c); },
    };
  }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(s) { this.childNodes = s === "" ? [] : [{ textContent: String(s) }]; }
  appendChild(n) { this.childNodes.push(n); return n; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, ev = {}) { for (const fn of this.listeners[type] || []) fn({ preventDefault() {}, target: this, ...ev }); }
  focus() { this.doc.activeElement = this; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
}

// byId: elements created on first getElementById. Extra selectors can be
// answered through `select` (selector -> element or array).
export function fakeDocument(select = {}) {
  const doc = { byId: {}, activeElement: null, listeners: {} };
  doc.body = new El(doc, "body");
  doc.activeElement = doc.body;
  doc.getElementById = (id) => (doc.byId[id] ||= new El(doc, "div", id));
  doc.createElement = (tag) => new El(doc, tag);
  doc.createTextNode = (s) => ({ textContent: String(s) });
  doc.querySelector = (q) => { const r = select[q]; return Array.isArray(r) ? r[0] || null : r || null; };
  doc.querySelectorAll = (q) => { const r = select[q]; return r ? (Array.isArray(r) ? r : [r]) : []; };
  doc.addEventListener = (type, fn) => { (doc.listeners[type] ||= []).push(fn); };
  doc.documentElement = new El(doc, "html");
  return doc;
}

// Wait for pending promise callbacks (fetch mocks resolve immediately).
export const flush = async (n = 20) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
