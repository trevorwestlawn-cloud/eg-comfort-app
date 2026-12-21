# EG Comfort: Inbound Lead System on GoHighLevel (v2)

**Goal:** Every egcomfort.com form submission (1) alerts the team within seconds and (2) gets an automatic email right away and texts once texting is approved, with follow-ups until the lead replies.

**Status (Dec 21, 2026):**
- **Website side: built and tested** (`website/api/lead.js`, form, privacy/terms pages, 19 automated tests, browser end-to-end test).
- **GoHighLevel side:** not started; account not created yet.

This v2 incorporates three independent reviews: API accuracy, SMS/email compliance, and an owner walkthrough. Every API fact is from GHL's public docs (sources at the end).

**Not legal advice.** Items marked ⚖️ need a lawyer.

---

## 1. How it works

```
egcomfort.com form ──POST──▶ /api/lead  (Vercel function, website/api/lead.js)
  bot checks: hidden field + "submitted too fast" → never enters GHL; flagged email copy only
  1. POST /contacts/upsert                 create/update contact, NO tags (upsert tags REPLACE all tags)
  2. POST /contacts/{id}/tags              merge-add: website-lead [+ sms-consent-service] [+ sms-consent-marketing]
  3. POST /contacts/{id}/workflow/{id}     enroll in "Team Alert" on EVERY submission (repeat leads too)
  4. POST /notes?locationId=…              form details + consent proof (timestamp, IP, browser, exact wording)
  5. Formspree email copy                  always during rollout (LEAD_EMAIL_COPY=always);
                                           later only if any GHL step fails, with the failure in the email

GHL workflow A, "Website Lead – Team Alert"   (re-entry ON, no time window)
  trigger: added by API (step 3) → internal notification: email + LeadConnector app push
                                   (+ SMS to staff once texting is approved)
GHL workflow B, "Website Lead – Follow-up"    (re-entry OFF, Stop on Response ON,
                                               time window Mon–Sat 9:00 AM–8:30 PM Central)
  trigger: Contact Tag added = website-lead
  → create opportunity "Leads" pipeline / "New Lead"
  → email #1 now
  → if tag sms-consent-service: SMS #1
  → wait 1 day → no reply: SMS #2 (if consent) + email #2
  → wait 2 days → no reply: email #3 → end
```

**Why the website enrolls the team alert directly.** A tag the contact already has is ignored when re-added, so a "tag added" trigger never fires for someone who submits again. Enrolling every submission into workflow A guarantees an alert every time. Workflow B still runs only once per contact, so nobody gets the whole sequence twice.

**Why messages are sent from GHL workflows, not our code.** Copy and timing can be edited without a deploy. GHL handles STOP/DND. Replies land in the GHL inbox and stop the sequence. The Workflows API is read-only, so workflows must be built in the UI anyway.

## 2. API facts (verified)

| Item | Value |
|---|---|
| Base URL | `https://services.leadconnectorhq.com` |
| Auth | `Authorization: Bearer <Private Integration Token>` created **inside the EG Comfort sub-account** (endpoints require a sub-account token) |
| Version header | `v3`, current and used for every call (configurable via `GHL_API_VERSION`; `2021-07-28` is also still supported) |
| Token scopes | **`contacts.write`, `notes.write`**. Nothing else. |
| Upsert | Matches by email/phone using the location's dedup priority. If email matches one contact and phone another, it updates the first and ignores the second, so set priority **Phone first, then Email**. |
| Add tags | Trims/lower-cases; tags the contact already has are ignored |
| Add to workflow | `POST /contacts/{contactId}/workflow/{workflowId}` |
| Notes | `POST /notes?locationId=` with `relations:[{objectKey:"contact",recordId}]`; the old `/contacts/{id}/notes` is deprecated |
| Rate limits | 100 req / 10 s burst per integration per location; 200,000/day per location. We use 4 calls per lead. |
| Token | Static until rotated. Rotate every 90 days; old and new both work for 7 days. |
| Plan | Starter ($97/mo) includes Private Integrations and these endpoints |

## 3. Decisions for Trevor (before or during setup)

1. **Phone number leads see.** Options: (a) port (469) 863-6262 into GHL; (b) keep it and use a new GHL number only for texting, forwarding calls to your phone; (c) new number everywhere. Recommendation: (b) for now, revisit later.
2. **Toll-free in parallel?** Local-number texting registration takes **4–6 weeks** per GHL. A toll-free number can be verified in days. Recommendation: register both and use whichever is approved first.
3. **Business address** for email footers (legally required in marketing email) and for the texting brand (must match the IRS EIN letter; **no PO box** for the texting brand). A PO box/private mailbox is fine for email footers.
4. **Exact legal name.** The site now uses "Energy Guys Comfort, LLC" and "EG Comfort". Confirm this matches the IRS CP 575 letter exactly. ⚖️ Confirm an assumed-name (DBA) certificate for "EG Comfort" is on file in Texas.
5. **Marketing texts: yes or no?** The form has a separate optional marketing box. If you will never send promotions, tell Claude to remove it and register a non-marketing use case.
6. **Who gets alerts and who answers leads** (names + phones/emails), and who owns the GHL login and the token.
7. ⚖️ **Texas telephone-solicitation registration (SB 140, Bus. & Com. Code ch. 302).** Since Sept 2023 Texas treats texts as telephone solicitation; some sellers must register with the Secretary of State. Ask a lawyer whether an exemption covers texting people who asked to be contacted. Do this **before** turning on lead texts.
8. ⚖️ **Lawyer review** of `/privacy.html` and `/terms.html`.

## 4. Steps, in order

### Step 1 – Website (Claude) ✅ built, ⏳ deploy
- `/api/lead`, two optional unchecked SMS consent boxes (service vs marketing, 12.5px), links to Privacy Policy + SMS Terms right under the boxes and in the footer, honeypot + timing bot checks, consent proof recorded, Formspree copy on every lead during rollout.
- **Safe to deploy now.** With no GHL variables set, every lead still goes to the Formspree email exactly as today.
- **Must be live before Step 5** (carriers check the form and policy pages).

### Step 2 – Create the GHL account (Trevor, ~30 min)
1. gohighlevel.com → start the trial on **Starter**. Signing up creates an *agency*; inside it create the **sub-account** "EG Comfort" (address, phone, timezone **America/Chicago**).
2. **Switch into the EG Comfort sub-account** (top-left account switcher) for everything below.
3. Settings → My Staff: add each person who gets alerts (mobile + email). Install the **LeadConnector** app on their phones and turn on push notifications.
4. Settings → Business Profile → **Contact Deduplication Preferences**: allow duplicates OFF; primary **Phone**, secondary **Email**.
5. Settings → Business Profile: copy the **Location ID** → send to Claude (not secret).

### Step 3 – Build the two workflows (Trevor with Claude's copy below, ~45 min)
- Pipeline (Opportunities → Pipelines): "Leads": New Lead → Contacted → Assessment Booked → Won / Lost. Whoever answers the lead moves the card.
- **Workflow A "Website Lead – Team Alert":** no trigger needed (the website enrolls contacts). Settings: **Allow re-entry ON**, no time window. Actions: Internal Notification → Email to the alert users; Internal Notification → In-App notification (app push). Add an SMS notification only after Step 5 is approved. Publish. Copy the workflow id from the URL (`…/workflow/<id>`) → send to Claude.
  - Email subject: `New web lead: {{contact.name}}`
  - Body: `{{contact.name}} · {{contact.phone}} · {{contact.email}} · ZIP {{contact.postal_code}}. Form details and consent are in the contact's notes. Reply within 5 minutes if you can.`
  - SMS to staff (later): `New web lead: {{contact.name}} {{contact.phone}} ZIP {{contact.postal_code}}. Open in GHL.`
- **Workflow B "Website Lead – Follow-up":** trigger Contact Tag **added** = `website-lead`. Settings: **Allow re-entry OFF**, **Stop on Response ON**, **Time Window Mon–Sat 9:00 AM–8:30 PM, Sunday off**. Actions as in section 1. Use **If/Else on tag `sms-consent-service`** before every SMS. Leave the SMS actions **off/drafted until Step 5 is approved**.
  - SMS #1: `Hi {{contact.first_name}}, this is EG Comfort. Thanks for requesting a home assessment! When's a good time for a quick call to schedule your on-site duct test? Reply STOP to opt out, HELP for help.`
  - SMS #2: `EG Comfort: Hi {{contact.first_name}}, following up on your assessment request. Reply with a day/time that works or call (469) 863-6262. Reply STOP to opt out.`
  - Email #1, subject `We got your request – EG Comfort`: thanks them; next step is a 10-minute call, then an on-site duct assessment; phone (469) 863-6262; signature.
  - Every email footer: `EG Comfort (Energy Guys Comfort, LLC) · [street address], [city], TX [ZIP] · (469) 863-6262 · You're receiving this because you requested an assessment at egcomfort.com.` Keep GHL's unsubscribe link ON.
- **Workflow C "SMS HELP reply":** trigger Customer Replied, message contains `HELP` → SMS: `EG Comfort (Energy Guys Comfort, LLC): For help call (469) 863-6262 or email admin@egcomfort.com. Msg & data rates may apply. Reply STOP to opt out.`

### Step 4 – Connect the website (Trevor + Claude, ~10 min)
1. Settings → **Private Integrations** (inside the sub-account) → Create: name `egcomfort.com website`, scopes **contacts.write** and **notes.write** → copy the token (shown once). **Do not paste it in chat.**
2. Vercel → eg-comfort-website → Settings → Environment Variables (Production):
   - `GHL_TOKEN` = token (**Sensitive**)
   - `GHL_LOCATION_ID` = Location ID
   - `GHL_NOTIFY_WORKFLOW_ID` = workflow A id
   Claude can add the two non-secret ones if you send the values.
3. Claude redeploys and runs test T1–T5 below. `LEAD_EMAIL_COPY` stays unset (= always email) until the tests pass for a week, then it can be set to `fallback`.

### Step 5 – Texting registration (Trevor, then 4–6 weeks of carrier review)
Prerequisites: Step 1 live; decisions 1–5 and 7 made.
1. Buy the number(s) (Phone System → Numbers). Set call forwarding to your mobile.
2. Trust Center → A2P 10DLC → **Manual setup** (not the chat-widget path). Brand: **Low Volume Standard** with legal name, EIN, address and an `@egcomfort.com` contact email. You need a personal mobile for a one-time code (it can't be the GHL number).
3. Campaign use case: **Low Volume Mixed** (marketing + account notifications; $1.50/mo). Paste:
   - **Campaign description:** `Energy Guys Comfort, LLC (https://egcomfort.com) is a Texas residential energy-efficiency contractor providing Aeroseal duct sealing and duct leakage testing. We send texts from our HighLevel CRM to homeowners who request a home assessment through our website form and check an optional SMS consent box. Messages include a reply to their request, scheduling follow-ups, appointment reminders and service updates. Only contacts who separately check our marketing box receive occasional offers. Recipients can reply to reach our staff. We do not buy, sell or share phone numbers or use third-party lead lists. We are doing DBA as EG Comfort.`
   - **How contacts opt in:** `Website form at https://egcomfort.com (the "Request your assessment" form, https://egcomfort.com/#cta) collects name, phone, email and ZIP. Below the fields are two separate, optional, unchecked checkboxes: [paste the service box text] and [paste the marketing box text]. The form submits with neither box checked, and those contacts receive no texts. Privacy Policy (https://egcomfort.com/privacy.html) and SMS Terms (https://egcomfort.com/terms.html) links sit directly under the checkboxes and in the footer. Replying STOP (or END, CANCEL, UNSUBSCRIBE, QUIT) opts out immediately with one confirmation text. HELP returns our phone and email.` Attach a screenshot of the form.
   - **Sample 1 (promotional):** `EG Comfort: Hi [First Name], this season we're offering $[Amount] off Aeroseal duct sealing. Book a free on-site assessment at https://egcomfort.com or reply here. Reply STOP to opt out.`
   - **Sample 2:** SMS #1 above, with `[First Name]` in place of the merge field. **Sample 3:** SMS #2 likewise.
   - Embedded links: **Yes**. Embedded phone numbers: **Yes**.
   - Opt-in confirmation: `EG Comfort: Thanks for your request! You're subscribed to texts about your assessment. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.`
   - Opt-out reply: `EG Comfort: You're unsubscribed and will get no more texts from us. Reply START to resubscribe.`
   - HELP reply: workflow C text.
4. Fees (pass-through): **$22.50 one-time**; **$1.50/month**; per-message carrier fees. Until approval, texts (to leads **and** staff) **will be blocked**, so leave SMS actions off.
5. After approval: turn on SMS actions in workflows A and B and send a test.

### Step 6 – Branded email domain (needs the domain account holder, ~15 min of their time)
Until done, lead emails send from GHL's shared domain (sender rewritten to `…@mg.msgsndr.com`).
1. In GHL: Settings → Email Services → Dedicated Domain and IP → Add Domain → **`send.egcomfort.com`** (a subdomain used for nothing else) → GHL shows the records.
2. Send those records to the domain account holder with this note: *"Please ADD these records for send.egcomfort.com in Squarespace DNS. Don't change or delete any existing records; they keep the website and email working. Also tell me whether a `_dmarc.egcomfort.com` TXT record already exists."*
3. If no DMARC record exists, also add TXT `_dmarc.egcomfort.com` = `v=DMARC1; p=none; rua=mailto:admin@egcomfort.com`.
4. Verify in GHL (up to 24 h). Send from `admin@egcomfort.com`.

### Step 7 – Tests (Trevor + Claude, ~30 min, after Step 4; repeat SMS parts after Step 5)
- **T1 New lead, service box checked:** contact created with tags `website-lead` + `sms-consent-service`; note has details + consent proof; team alert email + app push within a minute; lead email #1 received; opportunity in New Lead; Formspree copy received.
- **T2 Same person submits again:** team alert fires again; no duplicate contact; staff-added tags (add one manually before the test) are still there; follow-up sequence does **not** restart.
- **T3 Email matches contact X, phone matches contact Y:** note which contact was updated (should follow Phone-first dedup).
- **T4 No boxes checked:** no SMS ever; email still sent.
- **T5 Break the token on purpose** (rename it in Vercel, redeploy): the lead still arrives by email with subject "GHL needs attention"; then restore.
- After Step 5: reply to SMS #1 → sequence stops; text `STOP` → confirmation + DND set; text `HELP` → help reply; submit at 10 PM → SMS waits until 9 AM.

### Ongoing operations
- If someone asks to stop texts any other way ("stop texting me", by email or phone), set DND on their contact by hand within 10 business days.
- Never text contacts without the `sms-consent-service` tag; promotions only to `sms-consent-marketing`.
- Rotate the token every 90 days (update `GHL_TOKEN` in Vercel during the 7-day overlap).
- Watch for "GHL needs attention" emails; they mean an API step failed.

## 5. Timeline and cost

| When | What works |
|---|---|
| Day 1 | Website changes live; leads still emailed via Formspree |
| ~Week 1 | GHL set up: instant team alerts (email + app push), automatic lead emails (shared domain), pipeline |
| +1–3 days after DNS | Branded `send.egcomfort.com` email |
| ~1–2 weeks | Toll-free texting (if used) |
| **4–6 weeks** | Local-number texting approved: lead SMS + staff SMS alerts |

**Monthly:** GHL Starter $97 + campaign $1.50 + phone number and per-message usage (a few dollars at current volume) ≈ **$100–130**.
**One-time:** $22.50 texting registration; optional lawyer review; possible Texas registration fee (⚖️ decision 7).
**Vercel/Formspree:** no change (the Formspree free tier is 50 emails/month; watch volume once copies go out on every lead).

## 6. Risks

| Risk | Mitigation |
|---|---|
| Lead lost because GHL is down, misconfigured or a step fails | Email copy on every lead during rollout; afterwards on any failure, with the failure listed |
| Repeat lead not alerted | Website enrolls every submission into workflow A |
| Staff tags or consent wiped by a resubmission | Upsert sends no tags; tags are only ever added |
| Bots spamming third parties through our email/SMS | Honeypot + timing check keep bots out of GHL; texts only with explicit consent. Optional: Vercel Firewall rate-limit rule on `/api/lead` |
| Texting registration rejected | Two separate unchecked boxes, privacy clause word for word, SMS Terms page, DBA statement, detailed descriptions (all above) |
| Texts at bad hours | Workflow B time window Mon–Sat 9–8:30 Central; Sunday off |
| Legal | ⚖️ items in section 3 |
| Token leak | Sensitive Vercel variable, two scopes only, 90-day rotation |

## Sources
- API reference (rendered Dec 21, 2026): Upsert Contact, Add Tags, Add Contact to Workflow, Create Note (v3 Notes), Send a New Message, Create Opportunity, Versioning, Rate Limits: https://marketplace.gohighlevel.com/docs/ (`/ghl/contacts/upsert-contact`, `/ghl/contacts/add-tags`, `/ghl/contacts/add-contact-to-workflow`, `/ghl/notes/create-note`, `/Versioning`, `/other/rate-limits`)
- Private Integrations: https://marketplace.gohighlevel.com/docs/Authorization/PrivateIntegrationsToken and https://help.gohighlevel.com/support/solutions/articles/155000003054
- Plans/API access: https://help.gohighlevel.com/support/solutions/articles/48001060529
- Contact Tag trigger: …/155000002482 · Internal notification: …/155000003202 · Workflow settings (re-entry, time window): …/48001239875
- A2P 10DLC: …/155000007411 · fees …/155000005200 · requirements and rejection codes: …/155000007237, …/155000007572, …/48001229784
- Dedicated sending domain: …/48001226115
- Contact deduplication: …/48001181714
- Official SDK `@gohighlevel/api-client` 3.1.1 (endpoint paths and request schemas)
