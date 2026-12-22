// GET /api/ghl-health
//
// Read-only check that the GoHighLevel connection is set up. It creates,
// changes and sends nothing. The response holds only yes/no results and HTTP
// status codes: never the token, ids or any contact data.
//
//   env      which of GHL_TOKEN / GHL_LOCATION_ID / GHL_NOTIFY_WORKFLOW_ID /
//            GHL_PHOTOS_WORKFLOW_ID / GHL_API_VERSION are set
//   contacts token + location work (GET /contacts/?limit=1, contacts.readonly)
//   workflow the notify workflow id exists and is published
//            (GET /workflows/, needs workflows.readonly; "unknown" without it)
//   email    a Formspree endpoint is set for the email copy

const GHL_BASE = "https://services.leadconnectorhq.com";
const DEFAULT_VERSION = "2021-07-28";
const TIMEOUT_MS = 6000;

async function ghlGet(path, env, fetchImpl) {
  const res = await fetchImpl(GHL_BASE + path, {
    headers: {
      Authorization: `Bearer ${env.GHL_TOKEN}`,
      Version: env.GHL_API_VERSION || DEFAULT_VERSION,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON body */ }
  return { status: res.status, ok: res.ok, json };
}

export async function ghlHealth(env = process.env, fetchImpl = fetch) {
  const set = k => Boolean(env[k] && String(env[k]).trim());
  const out = {
    env: {
      GHL_TOKEN: set("GHL_TOKEN"),
      GHL_LOCATION_ID: set("GHL_LOCATION_ID"),
      GHL_NOTIFY_WORKFLOW_ID: set("GHL_NOTIFY_WORKFLOW_ID"),
      GHL_PHOTOS_WORKFLOW_ID: set("GHL_PHOTOS_WORKFLOW_ID"),
      GHL_API_VERSION: set("GHL_API_VERSION"),
      BLOB_READ_WRITE_TOKEN: set("BLOB_READ_WRITE_TOKEN"),
      PHOTO_TOKEN_SECRET: set("PHOTO_TOKEN_SECRET"),
    },
    email: set("FORMSPREE_ENDPOINT") || set("VITE_FORMSPREE_ENDPOINT"),
    contacts: "not checked",
    workflow: "not checked",
  };
  if (!out.env.GHL_TOKEN || !out.env.GHL_LOCATION_ID) {
    out.contacts = "missing GHL_TOKEN or GHL_LOCATION_ID";
    out.ok = false;
    return out;
  }
  const loc = encodeURIComponent(env.GHL_LOCATION_ID);
  try {
    const r = await ghlGet(`/contacts/?locationId=${loc}&limit=1`, env, fetchImpl);
    out.contacts = r.ok ? "ok" : `failed (HTTP ${r.status})`;
  } catch (e) {
    out.contacts = `failed (${e.name === "TimeoutError" ? "timeout" : "network"})`;
  }
  if (!out.env.GHL_NOTIFY_WORKFLOW_ID) {
    out.workflow = "missing GHL_NOTIFY_WORKFLOW_ID";
  } else {
    try {
      const r = await ghlGet(`/workflows/?locationId=${loc}`, env, fetchImpl);
      if (r.status === 401 || r.status === 403) out.workflow = "unknown (token lacks workflows.readonly)";
      else if (!r.ok) out.workflow = `failed (HTTP ${r.status})`;
      else {
        const list = (r.json && r.json.workflows) || [];
        const wf = list.find(w => w.id === env.GHL_NOTIFY_WORKFLOW_ID);
        out.workflow = !wf ? "not found" : wf.status && wf.status !== "published" ? `found but ${wf.status}` : "ok";
      }
    } catch (e) {
      out.workflow = `failed (${e.name === "TimeoutError" ? "timeout" : "network"})`;
    }
  }
  out.ok = out.contacts === "ok" && (out.workflow === "ok" || out.workflow.startsWith("unknown"));
  return out;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }
  res.setHeader("Cache-Control", "no-store");
  const result = await ghlHealth(process.env);
  return res.status(200).json(result);
}
