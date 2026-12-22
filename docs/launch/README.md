# EG Comfort launch kit

Owner-facing checklists for getting egcomfort.com fully connected. Plain steps, in order.

`[BUSINESS PHONE]` appears throughout. It stands for the new GHL business number. The current (469) 863-6262 is being replaced. Once the new number exists, tell Claude so the website, privacy and terms pages are updated to match.

## What's in each file

| File | What it's for |
|---|---|
| [01-ghl-build-sheet.md](01-ghl-build-sheet.md) | GoHighLevel setup: business number ringing all 3 phones, voicemail script, website token + Vercel keys, tags, the "Aeroseal Jobs" pipeline, every workflow with its messages, texting (A2P) registration answers ready to paste, and the test lead. |
| [02-google-business-profile.md](02-google-business-profile.md) | Google Business Profile: status check, verification, name/category/service area, description, services with prices, Q&A, first 3 posts, photo shot list, review-request process. |
| [03-search-console.md](03-search-console.md) | Google Search Console: DNS verification (one TXT record in Squarespace), sitemap, requesting indexing, what to check in a week. |
| [04-faq-drafts-for-approval.md](04-faq-drafts-for-approval.md) | Draft answers for 8 FAQ questions the site doesn't answer yet (payment, tight ducts, timing, sealing day, sealant safety, HVAC warranty, sealing warranty, why not Aeroseal directly). Nothing goes live until you approve. |

## Tomorrow's order of operations

1. **Phone number** – 01, section A. Buy the number, ring all 3 phones, record the voicemail. (~30 min)
2. **GHL keys** – 01, sections B–E. Build the Team Alert workflow first (you need its id), create the token, add the 4 Vercel variables. Never paste the token in chat. (~60–90 min including workflows)
3. **Health check** – Claude runs it. Read-only: confirms the variables are set, the token reaches the right GHL location, and the workflow id exists. Claude redeploys if needed.
4. **Test lead** – 01, section G. One test with your own details, check GHL, delete the contact. (~15 min)
5. **Google Business Profile** – 02. Check status, verify if needed, paste the content. (~45 min, plus Google's review time)
6. **Search Console** – 03. Send the TXT record to whoever manages DNS, then sitemap and indexing requests. (~15 min once DNS is in)
7. **FAQ approvals** – 04. Fill in the blanks and send back; Claude adds approved answers to the site.

Texting registration (01, section F) can be submitted any time after step 4, once the new number is on the privacy and terms pages. Texts stay off until it's approved.

## Ground rules used in every file

- Price: $3,250 first AC system, $500 each additional (2 = $3,750, 3 = $4,250).
- Flow: see price on site → send 4 photos → 15-minute call → sealing by Aeroseal-certified technicians. You contract with and pay EG Comfort.
- Measured: 74.6% less duct leakage in our own McKinney home (296 → 75 CFM25). Bill changes are "observed," never promised.
- Not claimed anywhere: warranties, financing, licenses, reviews or certifications that aren't confirmed in writing; reply times beyond "within one business day."
