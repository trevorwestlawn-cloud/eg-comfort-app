# EG Comfort home visit app

The in-home sales tool for setters and home energy advisors. It runs on a phone or tablet.

| Role | Steps |
| --- | --- |
| Setter | The home, Listen, Look, What we found, Book the advisor |
| Advisor | The home, Listen, Look, What we found, How it works, Our own home, Your plan, Decide |

- **Photos** are taken at each stop of the home walk and kept only on that device. "End visit" deletes them.
- **Hand-off:** the setter taps "Pass visit to the advisor" and sends the file. The advisor taps "Open a setter's visit". The file holds the family's details and photos.
- **Coach** (top right) shows the goal, what to say, what to ask, what's missing and answers to common concerns.
- **Housecall Pro** receives an estimate with prices and notes, not photos. Setup is in [INTEGRATIONS.md](INTEGRATIONS.md).

## Where things are

| File | Holds |
| --- | --- |
| `src/salesModel.js` | Price, loss-estimate limits, our own home's results |
| `src/visit.js` | Questions, home walk, plan rules, coaching, notes and family summary |
| `src/screens.js`, `src/learn.js` | Screens |
| `src/photoStore.js` | Photo storage on the device |
| `api/` | Housecall Pro functions |

Prices and case-study numbers must match the website. `salesModel.test.js` fails if they don't.

## Commands

```bash
npm install
npm start                          # local app, without the api/ functions
npm test -- --watchAll=false
npm run build
```

`BUILD_SUMMARY.md`, `DEVELOPMENT.md`, `GETTING_STARTED.md` and `VERIFICATION.md` describe an earlier version and are out of date.
