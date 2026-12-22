# EG Comfort: Inbound Lead System on GoHighLevel (v3)

**Goal:** Every egcomfort.com form submission (1) alerts the team within seconds, (2) gets an automatic email right away, and (3) gets one photo reminder if no photos arrive, by text once texting is approved.

**Sales process this plan follows (decided Dec 22, 2026):**
1. The homeowner sees their price on the site: **$3,000 for the first AC system, $400 for each additional system in the same home** (2 = $3,400, 3 = $3,800). Cleaning and repairs are quoted separately.
2. They send photos. We review them within one business day.
3. A **15-minute phone or video call** confirms the price and answers questions.
4. Aeroseal's technicians do the sealing. The homeowner contracts with and pays EG Comfort.

No message offers a free or on-site duct test as the first step. Leakage is measured before and after, on sealing day.

**Status (Dec 22, 2026):**
- **Website lead handoff: live, not connected.** The production site has no GHL variables, so every lead goes to the Formspree email only.
- **Photo upload on the site: built, not merged** (branch `claude/pensive-babbage-45yr7g`). Until it is live, the confirmation screen asks people to email photos to admin@egcomfort.com.
- **GoHighLevel side:** no sign in this repo or in Vercel that it has been set up.

**Related documents, not merged yet.** `docs/launch/01-ghl-build-sheet.md` (branch `claude/pensive-babbage-45yr7g`) has the click-by-click GHL setup. `app/INTEGRATIONS.md` (branch `claude/nifty-shannon-d6atuw`) covers the in-home sales app. This plan uses the same pipeline, tags and message copy. Section 7 lists what must change in them.

The v2 API and compliance facts below came from GHL's public docs (sources at the end).

**Not legal advice.** Items marked ⚖️ need a lawyer.

---

## 1. How it works

```
egcomfort.com form ──POST──▶ /api/lead  (Vercel function, website/api/lead.js)
  bot checks: hidden field + "submitted too fast" → never enters GHL; flagged email copy only
  1. POST /contacts/upsert                 create/update contact, NO tags (upsert tags REPLACE all tags)
  2. POST /contacts/{id}/tags              merge-add: website-lead [+ sms-consent-service] [+ sms-consent-marketing]
  3. POST /contacts/{id}/workflow/{id}     enroll in E1 "Team Alert" on EVERY submission (repeat leads too)
  4. POST /notes?locationId=…              form details + consent proof (timestamp, IP, browser, exact wording)
  5. Formspree email copy                  always during rollout (LEAD_EMAIL_COPY=always);
                                           later only if any GHL step fails, with the failure in the email

E1 "Website Lead – Team Alert"    (re-entry ON, no time window)
  trigger: added by API (step 3) → internal notification: email + LeadConnector app push
                                   (+ SMS to staff once texting is approved)
E2 "New Lead"                     (re-entry OFF, no time window)
  trigger: tag added = website-lead
  → create opportunity "Aeroseal Jobs" / "New lead" → email #1 now
E3 "Photos Received"              (re-entry OFF)
  trigger: tag added = photos-received (set by the website upload, or by hand)
  → move card to "Photos received" → tell the team to book the 15-minute call → email #2
E4 "Photo Reminder"               (re-entry OFF, Stop on Response ON,
                                   time window Mon–Sat 9:00 AM–8:00 PM Central)
  trigger: tag added = website-lead
  → wait 24 hours
  → has photos-received, home-visit or visit-not-fit? → end
  → has sms-consent-service? → SMS #1, otherwise email #3 → end (one reminder only)
```

**Why the website enrolls the team alert directly.** A tag the contact already has is ignored when re-added, so a "tag added" trigger never fires for someone who submits again. Enrolling every submission into E1 guarantees an alert every time. E2 and E4 run only once per contact, so nobody gets duplicate cards or repeat reminders.

**Why messages are sent from GHL workflows, not our code.** Copy and timing can be edited without a deploy. GHL handles STOP/DND. Replies land in the GHL inbox and stop the sequence. The Workflows API is read-only, so workflows must be built in the UI anyway.

## 2. API facts (verified)

| Item | Value |
|---|---|
| Base URL | `https://services.leadconnectorhq.com` |
| Auth | `Authorization: Bearer <Private Integration Token>` created **inside the EG Comfort sub-account** (endpoints require a sub-account token) |
| Version header | `v3`, current and used for every call (configurable via `GHL_API_VERSION`; `2021-07-28` is also still supported). The photo-upload branch changes the website default to `2021-07-28`; test T1 confirms notes still save. |
| Token scopes | **`contacts.readonly`, `contacts.write`, `notes.write`, `workflows.readonly`**. The two read scopes are for the read-only health check in the photo-upload branch. |
| Upsert | Matches by email/phone using the location's dedup priority. If email matches one contact and phone another, it updates the first and ignores the second, so set priority **Phone first, then Email**. |
| Add tags | Trims/lower-cases; tags the contact already has are ignored |
| Add to workflow | `POST /contacts/{contactId}/workflow/{workflowId}` |
| Notes | `POST /notes?locationId=` with `relations:[{objectKey:"contact",recordId}]`; the old `/contacts/{id}/notes` is deprecated |
| Rate limits | 100 req / 10 s burst per integration per location; 200,000/day per location. We use 4 calls per lead. |
| Token | Static until rotated. Rotate every 90 days; old and new both work for 7 days. |
| Plan | Starter ($97/mo) includes Private Integrations and these endpoints |

## 3. Decisions for Trevor (before or during setup)

1. **Phone number leads see.** The build sheet replaces (469) 863-6262 with a new GHL number that rings all three phones. `[BUSINESS PHONE]` below means that number. The website, privacy and terms pages must show it before Step 5.
2. **Toll-free in parallel?** Local-number texting registration takes **4–6 weeks** per GHL. A toll-free number can be verified in days. Recommendation: register both and use whichever is approved first.
3. **Business address** for email footers (legally required in marketing email) and for the texting brand (must match the IRS EIN letter; **no PO box** for the texting brand). A PO box/private mailbox is fine for email footers.
4. **Exact legal name.** The site now uses "Energy Guys Comfort, LLC" and "EG Comfort". Confirm this matches the IRS CP 575 letter exactly. ⚖️ Confirm an assumed-name (DBA) certificate for "EG Comfort" is on file in Texas.
5. **Marketing texts: yes or no?** The form has a separate optional marketing box. If you will never send promotions, tell Claude to remove it and register a non-marketing use case.
6. **Who gets alerts and who answers leads** (names + phones/emails), and who owns the GHL login and the token.
7. ⚖️ **Texas telephone-solicitation registration (SB 140, Bus. & Com. Code ch. 302).** Since Sept 2023 Texas treats texts as telephone solicitation; some sellers must register with the Secretary of State. Ask a lawyer whether an exemption covers texting people who asked to be contacted. Do this **before** turning on lead texts.
8. ⚖️ **Lawyer review** of `/privacy.html` and `/terms.html`.
9. ⚖️ **Missed-call text-back: yes or no?** The build sheet (E5) texts people who call and miss us. They never checked the consent box, so it breaks this plan's own rule. Recommendation: leave it **off** and out of the texting registration unless the lawyer approves it.

## 4. Steps, in order

### Step 1 – Website (Claude) ✅ live
- `/api/lead`, two optional unchecked SMS consent boxes (service vs marketing, 12.5px), links to Privacy Policy + SMS Terms right under the boxes and in the footer, honeypot + timing bot checks, consent proof recorded, Formspree copy on every lead during rollout.
- With no GHL variables set, every lead goes to the Formspree email.
- **Must be live before Step 5** (carriers check the form and policy pages).

### Step 2 – Create the GHL account (Trevor, ~30 min)
1. gohighlevel.com → start the trial on **Starter**. Signing up creates an *agency*; inside it create the **sub-account** "EG Comfort" (address, phone, timezone **America/Chicago**).
2. **Switch into the EG Comfort sub-account** (top-left account switcher) for everything below.
3. Settings → My Staff: add each person who gets alerts (mobile + email). Install the **LeadConnector** app on their phones and turn on push notifications.
4. Settings → Business Profile → **Contact Deduplication Preferences**: allow duplicates OFF; primary **Phone**, secondary **Email**.
5. Settings → Business Profile: copy the **Location ID** → send to Claude (not secret).

### Step 3 – Build the pipeline and workflows (Trevor with Claude's copy below, ~60–90 min)
**Pipeline** (Opportunities → Pipelines): `Aeroseal Jobs`, stages in this order and spelled exactly like this, because the sales app looks them up by name:

| Stage | Card moves here when | Moved by |
|---|---|---|
| New lead | Form submitted | E2 |
| Photos received | Photos arrive | E3 |
| Call booked | The 15-minute call has a time | Person |
| Visit booked | A home visit is booked (only some homes need one) | Sales app |
| Follow-up | They need more time | Person or sales app |
| Sold | They sign with EG Comfort | Person or sales app |
| Scheduled | Sealing day is set | Person |
| Sealed | Sealing is done | Person |
| Report sent | Before/after leakage report is sent | Person |
| Lost | Not a fit, or they said no | Person or sales app |

**Photos that arrive by reply or at admin@egcomfort.com:** add the tag `photos-received` to the contact by hand. GHL can't see mail sent to admin@, so without the tag that person still gets a reminder for photos they already sent.

**E1 "Website Lead – Team Alert":** no trigger needed (the website enrolls contacts). Settings: **Allow re-entry ON**, no time window. Actions: Internal Notification → Email to the alert users; Internal Notification → In-App notification (app push). Add an SMS notification only after Step 5 is approved. Publish. Copy the workflow id from the URL (`…/workflow/<id>`) → send to Claude.
- Email subject: `EG Comfort web lead: {{contact.name}}`
- Body: `{{contact.name}} · {{contact.phone}} · {{contact.email}} · ZIP {{contact.postal_code}}. This is a new form or new photos. Price shown, photos and consent are in the contact's notes. Reply within one business day, sooner if you can.`
- SMS to staff (later): `New EG Comfort lead: {{contact.name}} {{contact.phone}} ZIP {{contact.postal_code}}. Open in LeadConnector.`

**E2 "New Lead":** trigger Contact Tag **added** = `website-lead`. Settings: **Allow re-entry OFF**, no time window (email #1 is a reply to their request). Actions: Create Opportunity in `Aeroseal Jobs` / `New lead`, duplicates OFF → send email #1.
- Email #1, subject `Your Aeroseal price and next step`:
  ```
  Hi {{contact.first_name}},

  Thanks for checking your price with EG Comfort. Aeroseal duct sealing is $3,000 for the first AC system and $400 for each additional system in the same home. That includes leakage tests before and after, and a written report.

  Next step: if you haven't sent your photos yet, just reply to this email with these 4:

  1. Your indoor unit (furnace or air handler)
  2. The return grille where the filter goes
  3. The label on your outdoor unit
  4. Your attic ducts, only if you can safely reach them

  We review them within one business day, then confirm your price on a quick 15-minute call. It only changes if your photos show a repair or cleaning is needed first, and we quote that before any work. Nobody comes to your home until you know the price.

  EG Comfort
  [BUSINESS PHONE]
  ```

**E3 "Photos Received":** trigger Contact Tag **added** = `photos-received`. Settings: **Allow re-entry OFF**. Actions: Create/Update Opportunity → `Photos received` → Internal Notification (email + push) → send email #2.
- Internal notification: `Photos in: {{contact.name}} {{contact.phone}}. Review them and book the 15-minute call.`
- Email #2, subject `We got your photos`: `Hi {{contact.first_name}}, thanks for the photos. We'll look them over and reach out within one business day to set up a quick 15-minute call. – EG Comfort, [BUSINESS PHONE]`

**E4 "Photo Reminder":** trigger Contact Tag **added** = `website-lead`. Settings: **Allow re-entry OFF**, **Stop on Response ON**, **Time Window Mon–Sat 9:00 AM–8:00 PM, Sunday off**. Wait 24 hours → If/Else: tag `photos-received`, `home-visit` or `visit-not-fit` → end → If/Else on `sms-consent-service`: yes → SMS #1, no → email #3. **Until Step 5 is approved, send email #3 on both branches.**
- SMS #1: `Hi {{contact.first_name}}, it's EG Comfort. To confirm your Aeroseal price we just need 4 photos: your indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label, and attic ducts only if you can safely reach them. Reply here with the photos. Reply STOP to opt out.`
- Email #3, subject `4 quick photos to confirm your price`: `Hi {{contact.first_name}}, to confirm your Aeroseal price we just need 4 photos from your phone: your indoor unit, the return grille where the filter goes, the outdoor unit label, and your attic ducts only if you can safely reach them. Just reply to this email with them. Can't get one? Send what you have and we'll help on the 15-minute call. – EG Comfort, [BUSINESS PHONE]`

**Texts staff send by hand** (save as snippets; only to contacts with `sms-consent-service`, after Step 5):
- Book the call: `EG Comfort: Thanks for the photos, {{contact.first_name}}. What day and time work for a quick 15-minute call to go over them and confirm your price? Reply STOP to opt out.`
- Call confirmed: `EG Comfort: Thanks for the photos, {{contact.first_name}}. Your 15-minute call is set for [Day] at [Time]. Reply to reschedule. Reply STOP to opt out.`

**HVAC partner alert:** trigger Contact Tag **added** = `hvac-partner-lead` → Internal Notification: `HVAC PARTNER inquiry (not a homeowner): {{contact.name}} {{contact.phone}} {{contact.email}}. No photo request; call them back personally.` Partners never get `website-lead`, so E2 and E4 never run for them.

**SMS HELP reply** (after Step 5): trigger Customer Replied, message contains `HELP` → SMS: `EG Comfort (Energy Guys Comfort, LLC): For help call [BUSINESS PHONE] or email admin@egcomfort.com. Msg & data rates may apply. Reply STOP to opt out.`

**Every email footer:** `EG Comfort (Energy Guys Comfort, LLC) · [street address], [city], TX [ZIP] · [BUSINESS PHONE] · You're receiving this because you requested a price at egcomfort.com.` Keep GHL's unsubscribe link ON.

### Step 4 – Connect the website (Trevor + Claude, ~10 min)
1. Settings → **Private Integrations** (inside the sub-account) → Create: name `egcomfort.com website`, the four scopes in section 2 → copy the token (shown once). **Do not paste it in chat.**
2. Vercel → eg-comfort-website → Settings → Environment Variables (Production):
   - `GHL_TOKEN` = token (**Sensitive**)
   - `GHL_LOCATION_ID` = Location ID
   - `GHL_NOTIFY_WORKFLOW_ID` = E1 workflow id
   Claude can add the two non-secret ones if you send the values.
3. Claude redeploys and runs test T1–T5 below. `LEAD_EMAIL_COPY` stays unset (= always email) until the tests pass for a week, then it can be set to `fallback`.

### Step 5 – Texting registration (Trevor, then 4–6 weeks of carrier review)
Prerequisites: Step 1 live; decisions 1–5, 7 and 9 made; `[BUSINESS PHONE]` on the privacy and terms pages.
1. Buy the number(s) (Phone System → Numbers). Set call forwarding to your mobile.
2. Trust Center → A2P 10DLC → **Manual setup** (not the chat-widget path). Brand: **Low Volume Standard** with legal name, EIN, address and an `@egcomfort.com` contact email. You need a personal mobile for a one-time code (it can't be the GHL number).
3. Campaign use case: **Low Volume Mixed** (marketing + account notifications; $1.50/mo). Paste:
   - **Campaign description:** `Energy Guys Comfort, LLC, doing business as EG Comfort (https://egcomfort.com), is a Texas residential company providing Aeroseal duct sealing with before-and-after duct leakage testing. We text homeowners who request a price through our website form and check an optional SMS consent box. Messages include replies to their request, requests for photos of their HVAC equipment, scheduling for a 15-minute call, appointment reminders and service updates. Only contacts who separately check our optional marketing box receive occasional offers. Recipients can reply to reach our staff. We do not buy, sell or share phone numbers or use third-party lists.`
   - **How contacts opt in:** `Website form at https://egcomfort.com (the "Get your price" form, https://egcomfort.com/#cta) collects name, phone, email and ZIP. Below the fields are two separate, optional, unchecked checkboxes: [paste the service box text] and [paste the marketing box text]. The form submits with neither box checked, and those contacts receive no texts. Privacy Policy (https://egcomfort.com/privacy) and SMS Terms (https://egcomfort.com/terms) links sit directly under the checkboxes and in the footer. Replying STOP (or END, CANCEL, UNSUBSCRIBE, QUIT) opts out immediately with one confirmation text. HELP returns our phone and email.` Copy the box texts from `website/api/lead.js` (`SMS_SERVICE_TEXT`, `SMS_MARKETING_TEXT`). Attach a screenshot of the form.
   - **Sample 1:** SMS #1 above, with `[First Name]` in place of the merge field.
   - **Sample 2:** the "Call confirmed" text above, likewise.
   - **Sample 3 (promotional):** `EG Comfort: Hi [First Name], this spring we're offering [offer] on Aeroseal duct sealing. Details at https://egcomfort.com. Reply STOP to opt out.`
   - Embedded links: **Yes**. Embedded phone numbers: **Yes**.
   - Opt-in confirmation: `EG Comfort: Thanks for your request! You're subscribed to texts about your request. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.`
   - Opt-out reply: `EG Comfort: You're unsubscribed and will get no more texts from us. Reply START to resubscribe.`
   - HELP reply: the SMS HELP reply text above.
4. Fees (pass-through): **$22.50 one-time**; **$1.50/month**; per-message carrier fees. Until approval, texts (to leads **and** staff) **will be blocked**, so leave SMS actions off.
5. After approval: turn on the SMS actions in E1 and E4 and the HELP reply, and send a test.

### Step 6 – Branded email domain (needs the domain account holder, ~15 min of their time)
Until done, lead emails send from GHL's shared domain (sender rewritten to `…@mg.msgsndr.com`).
1. In GHL: Settings → Email Services → Dedicated Domain and IP → Add Domain → **`send.egcomfort.com`** (a subdomain used for nothing else) → GHL shows the records.
2. Send those records to the domain account holder with this note: *"Please ADD these records for send.egcomfort.com in Squarespace DNS. Don't change or delete any existing records; they keep the website and email working. Also tell me whether a `_dmarc.egcomfort.com` TXT record already exists."*
3. If no DMARC record exists, also add TXT `_dmarc.egcomfort.com` = `v=DMARC1; p=none; rua=mailto:admin@egcomfort.com`.
4. Verify in GHL (up to 24 h). Send from `admin@egcomfort.com`.

### Step 7 – Tests (Trevor + Claude, ~30 min, after Step 4; repeat SMS parts after Step 5)
- **T1 New lead, 2 AC systems, service box checked:** contact created with tags `website-lead` + `sms-consent-service`; note has details, "Price shown: $3,400" and consent proof; team alert email + app push within a minute; email #1 received; card in New lead; Formspree copy received.
- **T2 Same person submits again:** team alert fires again; no duplicate contact; staff-added tags (add one manually before the test) are still there; no second card, and email #1 and the reminder do **not** repeat.
- **T3 Email matches contact X, phone matches contact Y:** note which contact was updated (should follow Phone-first dedup).
- **T4 No boxes checked:** no SMS ever; email still sent.
- **T5 Break the token on purpose** (rename it in Vercel, redeploy): the lead still arrives by email with subject "GHL needs attention"; then restore.
- **T6 Photos:** add `photos-received` (or upload on the site once that is live) → card moves to Photos received, team is told, email #2 arrives, and no reminder comes the next day. Without photos, email #3 arrives after 24 hours.
- After Step 5: reply to SMS #1 with a photo → it shows in the GHL inbox; text `STOP` → confirmation + DND set; text `HELP` → help reply; submit at 10 PM → the reminder waits until 9 AM two mornings later (24 hours, then the window).

### Ongoing operations
- If someone asks to stop texts any other way ("stop texting me", by email or phone), set DND on their contact by hand within 10 business days.
- Never text contacts without the `sms-consent-service` tag; promotions only to `sms-consent-marketing`.
- Rotate the token every 90 days (update `GHL_TOKEN` in Vercel during the 7-day overlap).
- Watch for "GHL needs attention" emails; they mean an API step failed.

## 5. Timeline and cost

| When | What works |
|---|---|
| Day 1 | Website changes live; leads still emailed via Formspree |
| ~Week 1 | GHL set up: instant team alerts (email + app push), price email and photo reminder (shared domain), pipeline |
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
| Repeat lead not alerted | Website enrolls every submission into E1 |
| Staff tags or consent wiped by a resubmission | Upsert sends no tags; tags are only ever added |
| Bots spamming third parties through our email/SMS | Honeypot + timing check keep bots out of GHL; texts only with explicit consent. Optional: Vercel Firewall rate-limit rule on `/api/lead` |
| Texting registration rejected | Two separate unchecked boxes, privacy clause word for word, SMS Terms page, DBA statement, detailed descriptions (all above) |
| Texts at bad hours | E4 time window Mon–Sat 9–8 Central; Sunday off |
| Asked for photos they already sent | E4 checks `photos-received`; staff add it by hand for emailed photos |
| Legal | ⚖️ items in section 3 |
| Token leak | Sensitive Vercel variable, only the scopes in section 2, 90-day rotation |

## 7. Before the other branches merge

- **Build sheet:** add the `Visit booked` and `Follow-up` stages, email #1 (E2), and the `home-visit` / `visit-not-fit` exit in E4. Take the missed-call sentences out of F3 and F5 unless decision 9 is yes.
- **Sales app:** its pipeline name and stages match section 4. It needs its own token and a `Home visits` calendar; see `app/INTEGRATIONS.md` on that branch.

## Sources
- API reference (rendered Dec 21, 2026): Upsert Contact, Add Tags, Add Contact to Workflow, Create Note (v3 Notes), Send a New Message, Create Opportunity, Versioning, Rate Limits: https://marketplace.gohighlevel.com/docs/ (`/ghl/contacts/upsert-contact`, `/ghl/contacts/add-tags`, `/ghl/contacts/add-contact-to-workflow`, `/ghl/notes/create-note`, `/Versioning`, `/other/rate-limits`)
- Private Integrations: https://marketplace.gohighlevel.com/docs/Authorization/PrivateIntegrationsToken and https://help.gohighlevel.com/support/solutions/articles/155000003054
- Plans/API access: https://help.gohighlevel.com/support/solutions/articles/48001060529
- Contact Tag trigger: …/155000002482 · Internal notification: …/155000003202 · Workflow settings (re-entry, time window): …/48001239875
- A2P 10DLC: …/155000007411 · fees …/155000005200 · requirements and rejection codes: …/155000007237, …/155000007572, …/48001229784
- Dedicated sending domain: …/48001226115
- Contact deduplication: …/48001181714
- Official SDK `@gohighlevel/api-client` 3.1.1 (endpoint paths and request schemas)
