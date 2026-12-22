# 01 – GoHighLevel build sheet

Do these in order. Work inside the **EG Comfort sub-account** (top-left account switcher), not the agency view.

GHL moves menus often. If a label below doesn't match your screen, search GHL's help center for the bold term.

`[BUSINESS PHONE]` = the new GHL number you buy in section A. Swap it in everywhere once you have it.

---

## A. Business phone number (rings all 3 phones)

### A1. Buy the number
1. Settings → **Phone System** (or Phone Numbers) → **Add Number**.
2. Search area code **469** or **214** (McKinney / Collin County). 972 is fine too.
3. Pick a number with **SMS + Voice + MMS** capability. Buy it.
4. Write it down. This is `[BUSINESS PHONE]`.

### A2. Add the 3 people as users
1. Settings → **My Staff** → **Add Employee**.
2. For each person: name, work email, **their cell number**, role **User** (one person stays Admin).
3. Under each user's **Call & Voicemail settings**: turn on **Forward calls to** their cell phone.
4. Each person installs the **LeadConnector** app (App Store / Google Play), logs in with their GHL user, and turns on **push notifications**.

### A3. Make every call ring all 3 phones at once
1. Settings → Phone System → Numbers → click `[BUSINESS PHONE]` → **Edit**.
2. Inbound call routing: choose **ring all assigned users simultaneously** (not round-robin). Assign all 3 users.
3. Ring timeout: **20–25 seconds**, then go to voicemail.
4. Turn on **call recording** only if you add a "this call may be recorded" line to the greeting. Texas is a one-party state, but callers from other states may not be. Simplest: leave recording **off**.
5. Turn on **voicemail transcription** and **missed call notifications** to all 3 users.
6. Test: call `[BUSINESS PHONE]` from a phone that is not one of the 3. All 3 should ring. Let it go to voicemail and confirm all 3 get the alert.

If your GHL version has no simultaneous-ring option on the number: build an **IVR / call workflow** (Automation → Workflows → trigger **Call Status** / inbound call) with a **Connect Call** action set to all 3 users at once.

### A4. Voicemail greeting (record it or upload it)
> "Thanks for calling EG Comfort. We seal leaky ducts with Aeroseal for homes across North Dallas–Fort Worth. We're on a job or another call right now. Leave your name, number and ZIP code and we'll call you back within one business day. You can also see your price and send us photos at egcomfort.com. Thanks!"

About 20 seconds. Record it in a quiet room. Upload under the number's **Voicemail** setting.

---

## B. Connect the website (Private Integration token + Vercel)

### B1. Create the token
1. Settings → **Private Integrations** → **Create new integration**.
2. Name: `egcomfort.com website`.
3. Check these scopes, and only these:
   - `contacts.readonly`
   - `contacts.write`
   - `workflows.readonly` (lets Claude confirm the workflow id is right)
   - `notes.write` **if it appears in the list.** The website saves the form details and consent proof as a contact note. If there's no separate Notes scope, skip it; contacts.write covers it.
4. Create → **copy the token**. It's shown once.
5. **Never paste the token in chat, email or a text.** It goes straight into Vercel (next step).

### B2. Get the two ids
- **Location ID:** Settings → Business Profile → **Location ID** (copy).
- **Workflow ID:** build workflow E1 "Website Lead – Team Alert" first (section E), publish it, then copy the id from the browser address bar: `…/workflow/<THIS-PART>`.

These two are not secret. You can send them to Claude.

### B3. Add the four Vercel environment variables
1. vercel.com → project **eg-comfort-website** → **Settings** → **Environment Variables**.
2. Add each one below. For each, tick **Production** and **Preview**.

| Name | Value | Sensitive? |
|---|---|---|
| `GHL_TOKEN` | the token from B1 | **Yes – turn on "Sensitive"** |
| `GHL_LOCATION_ID` | from B2 | no |
| `GHL_NOTIFY_WORKFLOW_ID` | Team Alert workflow id from B2 | no |
| `GHL_API_VERSION` | `2021-07-28` | no |

3. Save. Tell Claude "keys are in." Claude redeploys and runs the health check (README step 3).

Do not change `LEAD_EMAIL_COPY`. Leaving it unset means every lead also arrives by email, as a backup, while GHL is new.

---

## C. Contact settings and tags

### C1. Duplicate handling (do once)
Settings → Business Profile → **Contact Deduplication**: allow duplicates **OFF**; primary **Phone**, secondary **Email**.

### C2. Tags the website adds automatically
Create these under Contacts → **Tags** so they show in dropdowns. Spell them exactly (lower case, hyphens).

| Tag | Added when |
|---|---|
| `website-lead` | A homeowner submits the form |
| `hvac-partner-lead` | An HVAC contractor submits from /hvac-partners (they never get `website-lead`) |
| `sms-consent-service` | The person checked the optional service-text box |
| `sms-consent-marketing` | The person checked the optional marketing-text box |
| `photos-received` | The person uploaded photos on the site |

The in-home sales app (once it is live) adds these two, which stop the photo reminder. Create them now so E4 can use them:

| Tag | Added when |
|---|---|
| `home-visit` | A home visit was saved in the sales app |
| `visit-not-fit` | A visit ended as not a fit |

**If photos arrive by email or text instead:** open the contact and add `photos-received` by hand. That moves the card and stops the reminder.

**Hard rule:** no customer text ever goes to a contact without `sms-consent-service`. Promotions only to `sms-consent-marketing`.

---

## D. Pipeline "Aeroseal Jobs"

Opportunities → **Pipelines** → **Create pipeline** → name `Aeroseal Jobs`. Stages, in this order:

1. New lead
2. Photos received
3. Call booked
4. Visit booked (only if a home visit is needed)
5. Follow-up (they need more time)
6. Sold
7. Scheduled
8. Sealed
9. Report sent
10. Lost

Spell the stages exactly like this: the sales app finds them by name.

Who moves cards: workflows move 1→2. The sales app moves cards to Visit booked, Follow-up, Sold or Lost when a visit is saved. People move everything else.

---

## E. Workflows

General settings for every workflow below: Automation → Workflows → **Create Workflow** → **Start from scratch**. Set **Time zone: America/Chicago**. Click **Publish** when done (drafts don't run).

Customer-facing messages:
- Texts only go to contacts with tag `sms-consent-service`. Every text action sits behind an **If/Else** on that tag.
- The **first** text any contact gets includes "Reply STOP to opt out."
- **Texts are blocked until A2P approval (section F).** Build the text actions now but leave them **off / in draft**. Emails work now.
- Customer texts and reminders only Mon–Sat 9:00 AM–8:00 PM Central (Settings → **Time window** in the workflow). The E2 and E3 emails answer something the person just did, so they go out right away.
- Every customer email ends with this footer, with GHL's unsubscribe link ON: `EG Comfort (Energy Guys Comfort, LLC) · [street address], [city], TX [ZIP] · [BUSINESS PHONE] · You're receiving this because you requested a price at egcomfort.com.`

### E1. "Website Lead – Team Alert"
- **Trigger:** none needed. The website adds the contact to this workflow by API on **every** form submission, and again when photos are uploaded.
- **Settings:** Allow re-entry **ON**. No time window (alerts any time).
- **Actions:**
  1. **Internal Notification → Email** to all 3 users.
     Subject: `EG Comfort web lead: {{contact.name}}`
     Body: `{{contact.name}} · {{contact.phone}} · {{contact.email}} · ZIP {{contact.postal_code}}. This is a new form or new photos. Price shown, photos and consent are in the contact's notes. Call within one business day.`
  2. **Internal Notification → In-app / mobile push** to all 3 users. Same text, shortened.
  3. **Internal Notification → SMS** to all 3 users' cells: `New EG Comfort lead: {{contact.name}} {{contact.phone}} ZIP {{contact.postal_code}}. Open in LeadConnector.` (Staff SMS is also blocked until A2P approval. Leave off until then.)
- Copy this workflow's id for `GHL_NOTIFY_WORKFLOW_ID`.

**Why the opportunity is not created here:** this workflow runs on every submission and every photo upload. A "create opportunity" step here would make duplicate cards, or drag an existing card back to "New lead." The card is created once in E2.

### E2. "New Lead – Card and Price Email"
- **Trigger:** Contact Tag **added** = `website-lead`.
- **Settings:** Allow re-entry **OFF** (runs once per person). No time window.
- **Actions:**
  1. **Create Opportunity** → pipeline `Aeroseal Jobs`, stage `New lead`, name `{{contact.name}} – Aeroseal`, source `Website`. Allow duplicate opportunities **OFF**.
  2. **Send Email** to the contact, right away:
     Subject: `Your Aeroseal price and next step`
     Body:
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

### E3. "Photos Received"
- **Trigger:** Contact Tag **added** = `photos-received`.
- **Settings:** Allow re-entry OFF.
- **Actions:**
  1. **Create/Update Opportunity** → `Aeroseal Jobs` → stage **Photos received**.
  2. **Internal Notification → Email + push** to all 3 users: `Photos in: {{contact.name}} {{contact.phone}}. Review them (links in the contact's notes) and book the 15-minute call.`
  3. (Optional, email only) **Send Email** to the contact: subject `We got your photos`, body: `Hi {{contact.first_name}}, thanks for the photos. We'll look them over and reach out within one business day to set up a quick 15-minute call. – EG Comfort, [BUSINESS PHONE]`

### E4. "Photo Reminder"
- **Trigger:** Contact Tag **added** = `website-lead`.
- **Settings:** Allow re-entry OFF. **Stop on response ON.** Time window Mon–Sat 9 AM–8 PM.
- **Actions:**
  1. **Wait** 24 hours.
  2. **If/Else:** contact has tag `photos-received`, `home-visit` or `visit-not-fit` → **End** (they already sent photos, or we've already visited).
  3. **If/Else:** contact has tag `sms-consent-service`
     - **Yes → Send SMS** (off until A2P approval):
       `Hi {{contact.first_name}}, it's EG Comfort. To confirm your Aeroseal price we just need 4 photos: your indoor unit (furnace or air handler), the return grille where the filter goes, the outdoor unit label, and attic ducts only if you can safely reach them. Reply here with the photos. Reply STOP to opt out.`
     - **No → Send Email:**
       Subject: `4 quick photos to confirm your price`
       Body:
       ```
       Hi {{contact.first_name}},

       Thanks for checking your Aeroseal price with EG Comfort. To confirm it, we just need 4 photos from your phone:

       1. Indoor unit (furnace or air handler) – step back so the unit and the ducts on top or sides are in the shot.
       2. Return grille where the filter goes – the large vent where you change the filter.
       3. Outdoor unit label – close enough to read the model and serial numbers.
       4. Attic ducts – only if you can safely reach them. One wide shot from the attic opening. Don't walk across the attic.

       Just reply to this email with the photos. Can't get one? Send what you have and we'll help on a quick 15-minute call.

       EG Comfort (Energy Guys Comfort, LLC)
       [BUSINESS PHONE] · admin@egcomfort.com
       ```
  4. End. (One reminder only. No chains.)

While texting is still blocked, route everyone to the email branch: temporarily point both If/Else branches to the email, or simply leave the SMS action off. Switch the SMS on after A2P approval.

When photos come back by reply, someone adds `photos-received` by hand (section C2).

### E5. "Missed Call Text-Back" – leave OFF

**Don't build this unless a lawyer approves it.** People who call us never checked the text consent box, so this breaks the hard rule in C2. The registration in section F leaves it out. If it's approved, tell Claude before you submit section F, so the description and opt-in answers cover it. The missed-call alerts to staff in A3 are fine and stay on.

If approved, and only after A2P approval:
- **Trigger:** **Call Status** = missed / no answer on `[BUSINESS PHONE]` (inbound calls only).
- **Settings:** Allow re-entry ON, but add a filter or wait so a caller gets **at most one** text per day. Time window: any time is OK for a direct reply to a call, but Mon–Sat 8 AM–9 PM is safer.
- **Actions:**
  1. **Send SMS:** `Sorry we missed your call! This is EG Comfort (Aeroseal duct sealing). How can we help? You can also see your price at egcomfort.com. Reply STOP to opt out.`
  2. **Internal Notification → push** to all 3 users: `Missed call from {{contact.phone}}. Text-back sent.`
- Only goes to people who just called us. Never use it on imported lists.

### E6. "Partner Lead Alert"
- **Trigger:** Contact Tag **added** = `hvac-partner-lead`.
- **Settings:** Allow re-entry OFF.
- **Actions:**
  1. **Internal Notification → Email + push** to all 3 users: `HVAC PARTNER inquiry (not a homeowner): {{contact.name}} {{contact.phone}} {{contact.email}}. Details in notes. No photo request – call them back personally.`
- Partners also trigger E1 (the generic alert). That's fine: E6 flags that it's a contractor. Partners never get `website-lead`, so E2 and E4 never run for them.

### E7. "SMS HELP reply" (after A2P approval)
- **Trigger:** Customer Replied, message contains `HELP`.
- **Action:** Send SMS: `EG Comfort (Energy Guys Comfort, LLC): For help call [BUSINESS PHONE] or email admin@egcomfort.com. Msg & data rates may apply. Reply STOP to opt out.`

---

## F. A2P 10DLC texting registration (paste-ready)

Settings → Phone System → **Trust Center** → A2P 10DLC → **Manual setup**. Approval usually takes days to several weeks. Until then, all texts are blocked (customers and staff).

Have ready: the IRS EIN letter (CP 575) so the legal name and address match it exactly. Business address must be a street address, not a PO box.

### F1. Brand
| Field | Enter |
|---|---|
| Legal business name | `Energy Guys Comfort, LLC` (exactly as on the IRS letter) |
| DBA / brand name | `EG Comfort` |
| EIN | **enter yours** (do not send it to Claude or put it in any doc) |
| Business type | LLC / Private company |
| Industry | Construction / Home services (closest match shown) |
| Website | `https://egcomfort.com` |
| Support email | `admin@egcomfort.com` |
| Support phone | `[BUSINESS PHONE]` |
| Brand type | **Low Volume Standard** |

A one-time code goes to a mobile number for the brand contact. It can't be the GHL number.

### F2. Campaign use case

**Recommendation: "Low Volume Mixed."** Pushback on "Customer Care": the website form has a separate marketing-text checkbox. Customer Care does not allow promotional texts. Registering Customer Care while the form collects marketing consent is a mismatch reviewers can flag, and you could never send an offer. Low Volume Mixed covers both service texts and occasional offers, for low volume (well under 2,000 texts a day).

Choose **Customer Care** only if you decide never to send promotions. In that case, tell Claude to remove the marketing checkbox from the form first, and delete Sample 3 below.

### F3. Campaign description
```
Energy Guys Comfort, LLC, doing business as EG Comfort (https://egcomfort.com), is a Texas residential company providing Aeroseal duct sealing with before-and-after duct leakage testing. We text homeowners who request a price through our website form and check an optional SMS consent box. Messages include replies to their request, requests for photos of their HVAC equipment, scheduling for a 15-minute call, appointment reminders and service updates. Only contacts who separately check our optional marketing box receive occasional offers. Recipients can reply to reach our staff. We do not buy, sell or share phone numbers or use third-party lists.
```

### F4. Sample messages
1. `Hi [First Name], it's EG Comfort. To confirm your Aeroseal price we just need 4 photos: your indoor unit, the return grille where the filter goes, the outdoor unit label, and attic ducts only if you can safely reach them. Reply here with the photos. Reply STOP to opt out.`
2. `EG Comfort: Thanks for the photos, [First Name]. Your 15-minute call is set for [Day] at [Time]. Reply to reschedule. Reply STOP to opt out.`
3. `EG Comfort: Hi [First Name], this spring we're offering [offer] on Aeroseal duct sealing. Details at https://egcomfort.com. Reply STOP to opt out.` (promotional; marketing-consent contacts only)

Embedded links: **Yes**. Embedded phone numbers: **Yes**.

### F5. How contacts opt in
```
Contacts opt in on our website form at https://egcomfort.com/#cta, which collects name, phone, email and ZIP. Below the fields are two separate, optional checkboxes that are unchecked by default. The form submits with neither box checked, and those contacts receive no texts.

Service box text: "I agree to receive text messages from EG Comfort (Energy Guys Comfort, LLC) at the phone number provided about my request, including my price, photo requests, scheduling, appointment reminders, and service updates. Messages may be sent using automated technology, including an AI assistant. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase."

Marketing box text: "I agree to receive marketing text messages from EG Comfort (Energy Guys Comfort, LLC) about special offers, discounts, and seasonal promotions at the phone number provided. Message frequency varies. Message & data rates may apply. Text HELP for help, reply STOP to opt out. Consent is not a condition of purchase."

Links to our Privacy Policy (https://egcomfort.com/privacy) and SMS Terms (https://egcomfort.com/terms) sit directly under the checkboxes and in the site footer. We record the time, page and exact wording of each consent.
```
Attach a screenshot of the form with both boxes visible (unchecked).

The two box texts above are copied from the live site (`website/api/lead.js`, consent version 2026-12-22b). If the site wording changes, update this.

### F6. Keywords and replies
| Setting | Value |
|---|---|
| Opt-in keywords | `START`, `YES`, `UNSTOP` |
| Opt-in message | `EG Comfort: You're subscribed to texts about your request. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.` |
| Opt-out keywords | `STOP`, `END`, `CANCEL`, `UNSUBSCRIBE`, `QUIT`, `STOPALL` |
| Opt-out message | `EG Comfort: You're unsubscribed and will get no more texts from us. Reply START to resubscribe.` |
| Help keywords | `HELP`, `INFO` |
| Help message | `EG Comfort (Energy Guys Comfort, LLC): For help call [BUSINESS PHONE] or email admin@egcomfort.com. Msg & data rates may apply. Reply STOP to opt out.` |
| Privacy policy URL | `https://egcomfort.com/privacy` |
| Terms URL | `https://egcomfort.com/terms` |

**Before submitting:** the privacy and terms pages still list (469) 863-6262. Tell Claude the new number so the pages match `[BUSINESS PHONE]` before reviewers look.

Fees (passed through by GHL): one-time brand/campaign fees plus a small monthly campaign fee and per-message carrier fees. GHL shows the exact amounts before you submit.

---

## G. The test (after the keys are in and Claude's health check passes)

1. Claude gives you a **preview link** (or use egcomfort.com once confirmed).
2. Fill the form with **your own name, your own cell and your own email**, ZIP 75070, 2 AC systems. Check the **service** text box only.
3. On the success screen, upload any 4 test photos (they can be photos of anything).
4. In GHL, check within 2 minutes:
   - [ ] Contact exists with your name, phone, email, ZIP.
   - [ ] Tags: `website-lead`, `sms-consent-service`, `photos-received`. **Not** `sms-consent-marketing`.
   - [ ] Notes: form details with "Price shown: $3,400", plus the consent record; a second note listing the photo links.
   - [ ] All 3 phones got the Team Alert (email + app push), twice (form, then photos).
   - [ ] Opportunity in `Aeroseal Jobs` → now in **Photos received** (it started in New lead).
   - [ ] Your own inbox got `Your Aeroseal price and next step`, then `We got your photos` (if you turned on the optional E3 email).
   - [ ] The backup email copy also arrived at admin@egcomfort.com.
5. Submit the form a second time with the same phone. Check: Team Alert fires again, **no** second contact, **no** second opportunity, **no** second price email.
6. Clean up: open the contact → **Delete** contact (this removes its opportunity). Tell Claude, so it can confirm the test photos are deleted from storage too.

If anything fails, tell Claude what you saw. The lead is never lost: the backup email still arrives.
