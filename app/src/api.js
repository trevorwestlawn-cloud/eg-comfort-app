// Calls the serverless functions that talk to Housecall Pro. See INTEGRATIONS.md.
async function call(url, options) {
  let resp, data;
  try { resp = await fetch(url, options); } catch { throw new Error("No connection. Your visit is saved on this device; try again when you're online."); }
  try { data = await resp.json(); } catch { throw new Error("Housecall Pro can't be reached from this copy of the app."); }
  if (!resp.ok) throw new Error(data.error || data.message || "Something went wrong with Housecall Pro.");
  return data;
}

export const findProperty = (address) => call("/api/property?address=" + encodeURIComponent(address));

export const createEstimate = (payload) => call("/api/order", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
