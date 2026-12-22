# Connecting the visit app to GoHighLevel

Work inside the EG Comfort sub-account, not the agency view.

## 1. In GoHighLevel

1. **Pipeline** `Aeroseal Jobs` with at least these stages: `Visit booked` (or `Call booked`), `Sold`, `Lost`. A `Follow-up` stage is used if you have one.
2. **Calendar** named `Home visits`. Its notifications decide what families receive when a setter books, so check them.
3. **Private Integration** named `EG visit app`, separate from the website's, with these permissions:

| Permission | Used for |
| --- | --- |
| `contacts.readonly`, `contacts.write` | Finding and updating families, tags, tasks |
| `notes.write` | Visit notes |
| `opportunities.readonly`, `opportunities.write` | Pipeline card |
| `calendars.readonly`, `calendars/events.readonly`, `calendars/events.write` | Booked visits |
| `medias.write` | Photos |
| `invoices/estimate.write` | Draft estimates |
| `conversations/message.write` | Emailing the summary |
| `users.readonly` | Assigning work to the person signed in |

## 2. In Vercel

Project `eg-comfort-app`, Settings, Environment Variables. Add `APP_LOGINS`, `GHL_TOKEN` and `GHL_LOCATION_ID` (see `.env.example`), then redeploy. Never put the token or codes in a chat, email or text.

`APP_LOGINS` looks like `Sam Smith:first-long-random-code,Lee Jones:second-long-random-code`. To remove someone, delete their entry and redeploy; they are signed out everywhere.

## 3. Check it

Sign in and tap **Check the CRM connection** on the start screen. It reads only. Then run one visit with your own details, check the contact, and compare the draft estimate's total with the app before relying on it.

## What a saved visit does

| Outcome | Tag added | Pipeline card | Next step |
| --- | --- | --- | --- |
| Setter books the advisor | `advisor-visit-booked` | Visit booked | Appointment on `Home visits` |
| We need more time | `visit-follow-up` | Follow-up or Visit booked | Follow-up task at the agreed time |
| Yes | `visit-sold` | Sold, marked won | Task to book the technicians |
| Not for us | `visit-not-fit` | Lost | Open task closed |

Every visit also gets the tag `home-visit`, a note with photo links, and the plan's value on the card. An advisor's priced visit gets a draft estimate. Cards never move back, and a won job stays won unless it is saved as sold again. Saving twice updates the same records.

## Automations to build on the tags

Workflow, trigger **Contact Tag added**:

- `advisor-visit-booked`: reminder the day before.
- `visit-follow-up`: notify the owner if the task passes its time.
- `visit-sold`: tell the whole team and start the job checklist.
- `visit-not-fit`: stop other sequences.

In the website's photo-reminder workflow, end the sequence if the contact has `home-visit`. Otherwise families you have already visited are asked for photos.

The app never adds a texting-consent tag. Text only contacts who have `sms-consent-service`.

## Good to know

- Photos go to the CRM media library. The links can't be guessed, but anyone who has a link can open the photo.
- A second note, "Visit data for the EG Comfort app", lets the advisor reopen the visit. Don't edit it.
- `npm start` does not run the `api/` functions. Use `vercel dev`, or a deployment.
