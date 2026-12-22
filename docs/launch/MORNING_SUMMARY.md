# Morning summary — December 22, 2026

**Live site (egcomfort.com):** the audit fixes went live last night. **Vercel Web Analytics is on:** page views, sources, and the lead, call, CTA, quiz and partner events are being recorded. Check them under Vercel → eg-comfort-website → Analytics.

**Preview, not live:** https://eg-comfort-website-lzciinfi4-energy-guys.vercel.app. Everything below is waiting there for your OK before it goes to production.

## Built overnight
1. **Photo upload on the confirmation screen.**
   - Each photo has its own button and one line on how to take it:
     - indoor unit
     - return grille where the filter goes
     - outdoor unit label
     - attic ducts, only if safely reachable
     - optional extras
   - Homes with 2 or more systems are asked to photograph each system.
   - Photos are shrunk on the phone, which also strips location data, then uploaded to your Vercel storage.
   - The team gets an email with labeled links. Once GHL is connected, the links also go onto the contact as a note, with a "photos-received" tag.
   - The "email them to us" option stays as a backup.
   - The same 4-photo wording is now used everywhere on the site.
2. **GHL readiness.**
   - Fixed the API version setting.
   - Added a read-only **health check** page (`/api/ghl-health`). It confirms your keys and workflow work without creating anything or showing any secret. On the preview it correctly reports "GHL not configured yet".
3. **Phone number in one place.** When you have the new GHL number, I run one command and it changes on every page. I round-trip tested it, and a test fails if any old number is left behind.
4. **Photo security.** Each lead gets a signed upload pass that expires after 72 hours. I created its secret in Vercel; nobody has seen the value.
5. **Launch guides** in `docs/launch/`:
   - `01-ghl-build-sheet.md`: the phone number, keys, tags, pipeline, workflows with message text, and A2P answers ready to paste.
   - `02-google-business-profile.md`: verification steps plus ready-to-paste description, services, Q&A, posts and photo list.
   - `03-search-console.md`: the TXT record and sitemap steps.
   - `04-faq-drafts-for-approval.md`: payment, tight ducts, timing, sealing day, safety and warranty, each with what you must confirm.
6. **Tests:** 73 pass (up from 45). Lint and build are clean.

## Today, in order (about an hour)
1. **Buy the business number in GHL** and set it to ring all three phones (guide 01, part A). Send me the number.
2. **Add the GHL keys in Vercel** (guide 01, part B). Token scopes:
   - contacts.readonly
   - contacts.write
   - notes.write, if it's listed
   - workflows.readonly

   Never paste the token in chat.
3. **Tell me when that's done.** I'll swap in the new number, redeploy the preview and run the health check.
4. **Run one test lead from the preview** with your own name, and upload one photo. I'll confirm in the logs that every step worked, then you delete the test contact.
5. **Google Business Profile:** check its status and verify it (guide 02). Use the new number.
6. **Search Console:** submit the sitemap (guide 03).
7. **Approve the preview for production** when you're happy.

## Decisions still open
- **Aeroseal:** their written terms, and the warranty for the FAQ.
- **FAQ drafts:** approve or edit them (guide 04).
- **Photo retention and privacy wording.**
  - Photos are stored at links that can't be guessed but aren't password-protected.
  - Decide how long to keep them (I suggest 12 months).
  - Approve one privacy-policy line about uploaded photos.
- **Texting registration (A2P):** register as "Low Volume Mixed", because the form also asks for marketing-text consent. The alternative is to remove the marketing checkbox and register as "Customer Care".
- **Preview emails:** the email copy only works on production. The preview has no Formspree setting, so preview test leads and photos won't email; they will reach GHL once the keys are in.
