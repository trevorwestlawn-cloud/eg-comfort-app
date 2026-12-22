// Calls the serverless functions that talk to the CRM. See INTEGRATIONS.md.
// error.unsure means the request may have gone through even though no answer came back.
async function call(url, { method = "GET", body, waitMs = 20000 } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), waitMs);
  const fail = (msg, extra) => Object.assign(new Error(msg), extra);
  const photo = body instanceof Blob;
  try {
    let resp, data;
    try {
      resp = await fetch(url, {
        method, signal: ctl.signal, credentials: "same-origin",
        headers: { "x-eg-app": "1", ...(body ? { "Content-Type": photo ? "application/octet-stream" : "application/json" } : {}) },
        body: body ? (photo ? body : JSON.stringify(body)) : undefined,
      });
    } catch { throw fail("No answer from the server. Your visit is saved on this device.", { unsure: navigator.onLine !== false, offline: true }); }
    try { data = await resp.json(); } catch { throw fail("The server didn't give a clear answer.", { unsure: resp.ok || resp.status >= 500 }); }
    if (resp.status === 401 && url !== "/api/session") window.dispatchEvent(new Event("eg-signed-out"));
    if (!resp.ok) throw fail(data.error || "Something went wrong.", { unsure: Boolean(data.unsure), status: resp.status, match: data.match });
    return data;
  } finally { clearTimeout(timer); }
}
const post = (url, body, waitMs) => call(url, { method: "POST", body, waitMs });

export const getSession = () => call("/api/session");
export const signIn = (code) => post("/api/session", { code });
export const signOut = () => call("/api/session", { method: "DELETE" });
export const bookedVisits = () => call("/api/visits");
export const checkCrm = () => call("/api/crm-check");
export const findFamilies = (query) => post("/api/find", { query });
export const openFamily = (contactId) => post("/api/find", { contactId });
export const uploadPhoto = (blob, name) => post("/api/photo?name=" + encodeURIComponent(name), blob, 45000);
export const saveVisit = (visit) => post("/api/visit", visit, 90000);
export const emailSummary = (contactId, text) => post("/api/summary", { contactId, text });
