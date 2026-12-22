# EG Comfort home visit app

The in-home sales tool for setters and home energy advisors. It runs on a phone or tablet.

| Role | Steps |
| --- | --- |
| Setter | The home, Listen, Look, What we found, Book the advisor |
| Advisor | The home, Listen, Look, What we found, How it works, Our own home, Your plan, Decide |

- **Sign-in:** each person has their own access code. Nothing in the CRM can be read or changed without it.
- **The CRM is GoHighLevel.** "Save to CRM" updates the contact, pipeline card, notes, photos, next step and draft estimate. Setup is in [INTEGRATIONS.md](INTEGRATIONS.md).
- **Hand-off:** the setter saves, and the advisor taps the family under "Booked visits". With no signal, the setter can pass a file instead.
- **Photos** stay on the device until the visit is saved. "End visit" deletes the device's copy.
- **Coach** (top right) shows the goal, what to say, what to ask, what's missing and answers to common concerns.

## Where things are

| File | Holds |
| --- | --- |
| `src/salesModel.js` | Price, loss-estimate limits, our own home's results |
| `src/visit.js` | Questions, home walk, plan rules, coaching, notes and family summary |
| `src/screens.js`, `src/learn.js` | Screens |
| `src/photoStore.js` | Photo storage on the device |
| `src/api.js`, `api/` | Sign-in and CRM functions |

Prices and case-study numbers must match the website. `salesModel.test.js` fails if they don't.

## Commands

```bash
npm install
npm start                          # local app, without the api/ functions
npm test -- --watchAll=false      # visit rules
npm run test:api                   # sign-in and CRM functions, against a fake CRM
npm run demo                       # practice version: dist/practice.html
npm run build
```

`BUILD_SUMMARY.md`, `DEVELOPMENT.md`, `GETTING_STARTED.md` and `VERIFICATION.md` describe an earlier version and are out of date.
