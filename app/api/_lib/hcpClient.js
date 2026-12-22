// Housecall Pro API client -- shared between serverless functions.
// Reads credentials from environment variables set in the Vercel
// project settings.
//
// Required env vars:
//   HCP_API_KEY  -- Bearer token from your HCP developer account
//   HCP_API_BASE -- defaults to https://api.housecallpro.com if unset

const DEFAULT_BASE = "https://api.housecallpro.com";

function getConfig() {
  return {
    apiKey: process.env.HCP_API_KEY || "",
    base:   process.env.HCP_API_BASE || DEFAULT_BASE,
  };
}

function isConfigured() {
  return Boolean(process.env.HCP_API_KEY);
}

async function hcpRequest(path, options) {
  const cfg = getConfig();
  if (!cfg.apiKey) throw new Error("HCP_API_KEY is not set");

  const url = cfg.base + path;
  const opts = options || {};
  const headers = Object.assign({
    "Authorization": "Bearer " + cfg.apiKey,
    "Accept":        "application/json",
    "Content-Type":  "application/json",
  }, opts.headers || {});

  const resp = await fetch(url, Object.assign({}, opts, { headers: headers }));
  const text = await resp.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }

  if (!resp.ok) {
    const err = new Error("HCP API " + resp.status + ": " + (data.message || data.error || resp.statusText));
    err.status = resp.status;
    err.body = data;
    throw err;
  }
  return data;
}

const STREET_WORDS = { street: "st", avenue: "ave", drive: "dr", lane: "ln", road: "rd", court: "ct", circle: "cir", boulevard: "blvd", place: "pl", trail: "trl", parkway: "pkwy", terrace: "ter", north: "n", south: "s", east: "e", west: "w" };
function normalizeStreet(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim().split(/\s+/)
    .map(function(w) { return STREET_WORDS[w] || w; }).join(" ");
}
function isSameCustomer(c, address, zip, lastName) {
  const same = function(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); };
  if (lastName && c.last_name && !same(lastName, c.last_name)) return false;
  return (c.addresses || []).some(function(a) {
    if (normalizeStreet(a.street) !== normalizeStreet(address)) return false;
    return !zip || !a.zip || String(a.zip).slice(0, 5) === String(zip).trim().slice(0, 5);
  });
}

module.exports = {
  isSameCustomer: isSameCustomer,
  isConfigured: isConfigured,
  hcpRequest:   hcpRequest,

  // ---- Customer search by street address ----
  // Housecall Pro's search is fuzzy ("12 Test Ln" can return "112 Test Ln"), so
  // only an exact street match counts, plus ZIP and last name when both are known.
  // No match returns null, and the caller creates a new customer.
  searchCustomerByAddress: async function(address, zip, lastName) {
    if (!address || !address.trim()) return null;
    const q = encodeURIComponent(address.trim());
    // Note: Housecall Pro's search endpoint shape may differ between
    // API versions. Adjust the path / query param name if your account
    // uses a different revision (see INTEGRATIONS.md).
    const data = await hcpRequest("/customers?q=" + q + "&page_size=25");
    const list = data.customers || data.data || [];
    return list.find(function(c) { return isSameCustomer(c, address, zip, lastName); }) || null;
  },

  // ---- Create customer ----
  createCustomer: async function(customer) {
    return hcpRequest("/customers", {
      method: "POST",
      body: JSON.stringify({
        first_name:    customer.firstName,
        last_name:     customer.lastName,
        email:         customer.email || undefined,
        mobile_number: customer.phone || undefined,
        addresses:     customer.address ? [{
          street:  customer.address,
          city:    customer.city || "",
          state:   customer.state || "",
          zip:     customer.zip || "",
          country: "US",
          type:    "service",
        }] : undefined,
      }),
    });
  },

  // ---- Create estimate ----
  // line_items shape: { name, unit_price (cents), quantity, description }
  createEstimate: async function(payload) {
    return hcpRequest("/estimates", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
};
