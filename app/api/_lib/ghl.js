// GoHighLevel (the CRM). Setup, permissions and names are in INTEGRATIONS.md.
//
//   GHL_TOKEN         Sub-account Private Integration token. Sensitive.
//   GHL_LOCATION_ID   Sub-account (location) id.
//   GHL_PIPELINE      Optional pipeline name, default "Aeroseal Jobs".
//   GHL_CALENDAR      Optional calendar name, default "Home visits".
//
// Logs hold the step and status only: never names, phones, notes or the token.
const { AppError } = require("./auth");

const BASE = "https://services.leadconnectorhq.com";
const VERSION = "v3";
const TIMEOUT_MS = 9000;

class CrmError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function crm(env) {
  if (!env.GHL_TOKEN || !env.GHL_LOCATION_ID) throw new AppError(503, "The CRM isn't connected yet. Your visit is still saved on this device.");
  const loc = env.GHL_LOCATION_ID;
  async function call(method, path, body, query) {
    const form = body instanceof FormData;
    const url = BASE + path + (query ? "?" + new URLSearchParams(query) : "");
    let res, text;
    try {
      res = await fetch(url, {
        method,
        headers: Object.assign({ Authorization: "Bearer " + env.GHL_TOKEN, Version: VERSION, Accept: "application/json" }, body && !form ? { "Content-Type": "application/json" } : {}),
        body: body ? (form ? body : JSON.stringify(body)) : undefined,
        signal: AbortSignal.timeout(form ? 30000 : TIMEOUT_MS),
      });
      text = await res.text();
    } catch (e) {
      console.error("crm: " + method + " " + path.split("/")[1] + " no answer");
      throw new CrmError(504, "The CRM didn't answer");
    }
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
    if (!res.ok) {
      console.error("crm: " + method + " " + path.split("/")[1] + " " + res.status);
      throw new CrmError(res.status, (json && [].concat(json.message || json.error || "").join("; ")) || "");
    }
    return json || {};
  }
  return { loc, call, get: (path, query) => call("GET", path, null, query) };
}

// What went wrong, for the person using the app.
function explain(e, scope) {
  if (e.status === 401 || e.status === 403) return "the CRM token needs the " + scope + " permission";
  if (e.status === 504) return "the CRM didn't answer";
  return e.status ? "the CRM answered " + e.status : "it couldn't be done";
}
// For steps nothing can continue without.
const must = (promise, scope) => promise.catch((e) => {
  if (!(e instanceof CrmError)) throw e;
  throw new AppError(502, "The CRM couldn't do that: " + explain(e, scope) + ".", { unsure: e.status === 504 });
});

const byName = (list, name) => (list || []).find((x) => String(x.name || "").trim().toLowerCase() === String(name).trim().toLowerCase());

async function findPipeline(c, env) {
  const name = env.GHL_PIPELINE || "Aeroseal Jobs";
  const p = byName((await c.get("/opportunities/pipelines", { locationId: c.loc })).pipelines, name);
  if (!p) throw new AppError(502, 'there is no pipeline called "' + name + '"');
  return p;
}
async function findCalendar(c, env) {
  const name = env.GHL_CALENDAR || "Home visits";
  const cal = byName((await c.get("/calendars/", { locationId: c.loc })).calendars, name);
  if (!cal) throw new AppError(502, 'there is no calendar called "' + name + '"');
  return cal;
}

const isId = (x) => typeof x === "string" && /^[\w-]{5,64}$/.test(x);
function phoneNumber(raw) {
  const d = String(raw || "").replace(/\D/g, "");
  return d.length === 10 ? "+1" + d : d.length === 11 && d[0] === "1" ? "+" + d : null;
}

module.exports = { crm, CrmError, explain, must, byName, findPipeline, findCalendar, isId, phoneNumber };
