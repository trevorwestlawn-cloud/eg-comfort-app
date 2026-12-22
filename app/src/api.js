// Calls the serverless functions that talk to Housecall Pro. See INTEGRATIONS.md.
// error.unsure means the request may have gone through even though no answer came back.
async function call(url, options, waitMs = 45000) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), waitMs);
  const unsure = (msg) => Object.assign(new Error(msg), { unsure: navigator.onLine !== false });
  try {
    let resp, data;
    try { resp = await fetch(url, { ...options, signal: ctl.signal }); } catch { throw unsure("No answer from the server. Your visit is saved on this device."); }
    try { data = await resp.json(); } catch { throw resp.ok || resp.status >= 500 ? unsure("Housecall Pro didn't give a clear answer.") : new Error("Housecall Pro can't be reached from this copy of the app."); }
    if (!resp.ok) throw new Error(data.error || data.message || "Something went wrong with Housecall Pro.");
    return data;
  } finally { clearTimeout(timer); }
}

export const findProperty = (address, zip) => call("/api/property?address=" + encodeURIComponent(address) + "&zip=" + encodeURIComponent(zip || ""), {}, 15000);

export const createEstimate = (payload) => call("/api/order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
