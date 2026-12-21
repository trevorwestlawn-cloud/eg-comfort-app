# EG Comfort: Inbound Lead System on GoHighLevel

**Goal:** When someone submits the form on egcomfort.com, (1) the team is notified within seconds, and (2) the lead automatically gets a text and an email, with follow-ups until they reply or book.

**Status:** Plan, Dec 21, 2026. Built from GoHighLevel's (GHL) public documentation (sources at the end).

---

## 1. How it works

```
egcomfort.com form
      │  POST /api/lead   (Vercel serverless function, same project as the site)
      ▼
/api/lead
  1. Validate input, drop bots (honeypot field)
  2. Upsert contact in GHL           POST /contacts/upsert           scope: contacts.write
     - tags: ["website-lead"], source: "Website form"
     - SMS consent recorded in tags ("sms-consent") only when the box is checked
  3. Add a note with the form details POST /contacts/{id}/notes      scope: contacts.write   (best-effort)
  4. Fallback: if GHL is not configured or errors, forward to the
     existing Formspree email so no lead is ever lost
      │
      ▼
GHL workflow "Website Lead – Speed to Lead"   (built in the GHL UI)
  Trigger: Contact Tag added = website-lead
  a. Internal notification → SMS + email to the team (instant)
  b. Create/update opportunity in "Leads" pipeline, stage "New Lead"
  c. If tag sms-consent: send SMS to lead (instant)
  d. Send email to lead (instant)
  e. Wait 1 day → if no reply: follow-up SMS (if consent) + email
  f. Wait 2 more days → if no reply: final email
  g. Goal/exit: contact replies or books → stop the sequence
```

**Why messaging lives in GHL workflows rather than our code.** GHL's API has a "send message" endpoint (`POST /conversations/messages`), but sending from workflows is better:
- Message copy and timing can be edited in the GHL UI without a code deploy.
- GHL applies Do-Not-Disturb, STOP opt-outs and quiet hours to every message.
- Replies land in the GHL Conversations inbox and stop the sequence.

The Workflows API is read-only (`GET /workflows/`), so workflows can't be created by code anyway. The website only needs one capability: get the contact into GHL with the right tag.

## 2. API details (from GHL's public docs)

| Item | Value |
|---|---|
| Base URL | `https://services.leadconnectorhq.com` |
| Auth | `Authorization: Bearer <Private Integration Token>` |
| Version header | Required. The Private Integrations page examples use `Version: 2021-07-28`; the current API reference pages say "Send v3". **Confirm with the first live call**; our code reads it from `GHL_API_VERSION` (default `2021-07-28`). |
| Upsert contact | `POST /contacts/upsert`, body requires `locationId`; matches existing contacts by email/phone per the location's "Allow Duplicate Contact" setting. Safe to retry. |
| Add note | `POST /contacts/{contactId}/notes` (marked deprecated in the v3 reference, so treated as best-effort) |
| Create opportunity | `POST /opportunities/`, requires `pipelineId`, `locationId`, `name`, `status`, `contactId`, scope `opportunities.write`. **Not used by code:** the workflow creates it instead. |
| Send message | `POST /conversations/messages`, scope `conversations/message.write`. **Not used by code** (see above). |
| Rate limits | 100 requests / 10 s burst, 200,000 / day per location. We use 2 calls per lead. |
| Token lifetime | Static until rotated. GHL recommends rotating every 90 days; on rotation both tokens work for 7 days. |
| Plan | Private Integration Tokens and standard endpoints are available on **Starter ($97/mo)**. |

**Token scopes to select:** `contacts.write` and `contacts.readonly`. Nothing else is needed.

## 3. Work breakdown

### A. Website (Claude, can be done before GHL exists)
1. `website/api/lead.js`: serverless function implementing the flow above.
   - Env vars: `GHL_TOKEN` (sensitive), `GHL_LOCATION_ID`, optional `GHL_API_VERSION`, and the existing `VITE_FORMSPREE_ENDPOINT` reused as the fallback.
   - Phone normalized to E.164 (`+1XXXXXXXXXX`); name split into first/last.
   - Honeypot field; basic length limits; returns `{ ok: true }` or a 4xx/5xx.
   - Never logs the token. Logs contact id and outcome only.
2. Lead form changes:
   - POST to `/api/lead` instead of directly to Formspree.
   - Add an **unchecked** SMS consent checkbox with carrier-compliant wording (consent is not a condition of purchase; message frequency varies; msg & data rates may apply; reply STOP to opt out, HELP for help; link to the privacy policy).
   - Add hidden honeypot field.
3. `website/public/privacy.html`: privacy policy including the SMS section carriers look for ("mobile information will not be shared with third parties or affiliates for marketing/promotional purposes"). Link it in the footer.
   - **Not legal advice.** Have the policy reviewed before relying on it.
4. Test locally against a mock GHL server; deploy to a Vercel preview.

### B. GoHighLevel account (Trevor)
1. Sign up (Starter plan) and create the EG Comfort sub-account (business name, address, timezone America/Chicago).
2. Settings → Business Profile → copy the **Location ID** (send to Claude; not secret).
3. Settings → Private Integrations → Create → name "egcomfort.com website", scopes `contacts.write` + `contacts.readonly` → copy the token **once**.
4. Vercel → eg-comfort-website → Settings → Environment Variables:
   - `GHL_TOKEN` = token (mark Sensitive; Production + Preview)
   - `GHL_LOCATION_ID` = location id (Production + Preview)
   - Then redeploy (Claude can trigger this).
5. Settings → My Staff: make sure each person to notify has a user with a mobile number and email.

### C. Phone number and texting registration (Trevor, ~1–2 weeks of carrier review)
1. Buy a local LC Phone number (469/972/214) in GHL.
2. Trust Center → A2P 10DLC: register the **Brand** (Texas LLC legal name, EIN, address, website) and a **Campaign**.
   - Use case: "Customer care" / "Mixed" or "Low Volume Mixed". Expected volume is far below 2,000/day.
   - Opt-in description: "Customer submits the form at https://egcomfort.com and checks an optional, unchecked box consenting to texts." Include a screenshot of the form and the privacy policy URL.
   - Sample messages: copy the workflow SMS text.
3. Fees (pass-through, per GHL's fee page): about **$22.50 one-time** for Low Volume Standard brand + campaign + fast track, then **$1.50–$10/month** for the campaign depending on use case, plus per-message carrier fees.
4. Until approved, texts to leads may be blocked. Internal email notifications and lead emails work immediately.

### D. Email sending domain (needs DNS access from the domain account holder)
1. Works immediately on GHL's shared domain. GHL rewrites the sender to a `+…@mg.msgsndr.com` form, which looks less trustworthy.
2. Settings → Email Services → Dedicated Domain and IP → add `mail.egcomfort.com` → add the SPF/DKIM/(DMARC) records GHL shows at the domain's DNS host (Squarespace). Propagation up to 24 h.
3. **Do not** change existing A/CNAME records (they point the site at Vercel).

### E. Workflow build (Trevor in GHL; Claude provides copy)
- Pipeline "Leads": stages New Lead → Contacted → Assessment Booked → Won / Lost.
- Workflow "Website Lead – Speed to Lead" exactly as in section 1, plus:
  - Internal notification SMS: `New web lead: {{contact.name}} {{contact.phone}} ZIP {{contact.postal_code}}. Reply fast!`
  - Lead SMS (consent only): `Hi {{contact.first_name}}, this is EG Comfort. Thanks for reaching out about your home! When's a good time for a quick call to set up your duct assessment? Reply STOP to opt out.`
  - Lead email: subject "We got your request – EG Comfort"; body thanks them, explains next step (short call → on-site assessment), and gives the phone number.
  - "Allow re-entry" off; enable "Stop on response".

### F. End-to-end test (together)
1. Submit the live form with a team member's real phone/email (with consent checked).
2. Confirm in order: contact created with tags `website-lead` + `sms-consent`; note present; team SMS + email received; lead SMS + email received; opportunity in "New Lead".
3. Reply to the SMS → sequence stops.
4. Submit with GHL deliberately misconfigured (preview only) → Formspree fallback email arrives.
5. Submit without consent → no SMS to the lead, email still sent.

## 4. Costs (from GHL's published pricing)
- GHL Starter: $97/month (Unlimited $297 is unnecessary for one location).
- A2P 10DLC: ~$22.50 one-time + $1.50–$10/month + per-message carrier fees.
- LC Phone number and LC Email usage: small per-use charges billed through GHL.
- Vercel: no change (function usage is well within the current plan).

## 5. Risks and mitigations
| Risk | Mitigation |
|---|---|
| GHL outage or bad token loses leads | Function falls back to Formspree email; error logged in Vercel |
| A2P rejection (common for missing consent or privacy policy) | Consent checkbox + privacy policy shipped *before* registering |
| Version header mismatch (`2021-07-28` vs `v3`) | Configurable; verified on the first live call in test F |
| Note endpoint deprecated | Note is best-effort; tags and contact still created |
| Spam submissions trigger texts | Honeypot; SMS only with explicit consent; GHL DND respected |
| Token leak | Stored only as a Sensitive Vercel env var, minimal scopes, rotate every 90 days |
| Housecall Pro overlap | GHL is for lead capture and follow-up only; booked jobs continue in Housecall Pro (decide later whether to sync) |

## Sources
- Private Integrations: https://marketplace.gohighlevel.com/docs/Authorization/PrivateIntegrationsToken and https://help.gohighlevel.com/support/solutions/articles/155000003054
- API overview, plans, rate limits: https://help.gohighlevel.com/support/solutions/articles/48001060529
- Upsert Contact: https://marketplace.gohighlevel.com/docs/ghl/contacts/upsert-contact
- Create Note: https://marketplace.gohighlevel.com/docs/ghl/contacts/create-note
- Add Contact to Workflow: https://marketplace.gohighlevel.com/docs/ghl/contacts/add-contact-to-workflow
- Send a New Message: https://marketplace.gohighlevel.com/docs/ghl/conversations/send-a-new-message
- Create Opportunity: https://marketplace.gohighlevel.com/docs/ghl/opportunities/create-opportunity
- Official SDK (`@gohighlevel/api-client` 3.1.1), endpoint paths and request schemas
- Contact Tag trigger: https://help.gohighlevel.com/support/solutions/articles/155000002482
- Internal Notification action: https://help.gohighlevel.com/support/solutions/articles/155000003202
- A2P 10DLC: https://help.gohighlevel.com/support/solutions/articles/155000007411 and fees …/155000005200
- Dedicated sending domain: https://help.gohighlevel.com/support/solutions/articles/48001226115
