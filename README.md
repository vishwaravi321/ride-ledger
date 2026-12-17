# Ride Ledger

Personal fuel and running-cost tracker for a motorcycle. An installable web app (PWA) for Android,
offline-first, on the Firebase free (Spark) plan.

## Phase 1: fuel analytics

- Log each fill: odometer, litres, amount, full tank or not; optional date, fuel type, petrol pump, notes.
- Mileage uses the full-to-full method: distance between two full-tank fills divided by every litre added
  after the first of them, so partial top-ups are counted. "I missed logging a fill" breaks the chain.
- Stats: average, last, best and worst km/L; cost per km; average price per litre; spend per month;
  mileage per tank; petrol price trend; mileage by petrol pump; an alert when the last tank is 15% or more
  below the average of earlier tanks.
- CSV and JSON export; CSV import (`date, odometer, litres, amount` required; `full_tank, missed_previous,
  station, fuel_type, notes` optional; dates as YYYY-MM-DD).

## Stack

| Part | Choice |
|---|---|
| App | Vue 3 + Vite, `vite-plugin-pwa` |
| Data | Cloud Firestore with its persistent IndexedDB cache (works offline, syncs when online) |
| Sign-in | Firebase Auth, Google |
| Hosting | Firebase Hosting (`dist/`) |

Data lives at `users/{uid}/vehicles/{id}` and `users/{uid}/fuel_entries/{id}` (each entry carries
`vehicleId`). `firestore.rules` lets a signed-in user read and write only their own documents, and
checks field types.

## Development

Needs Node 20+.

```sh
npm install
npm test              # unit tests for the fuel maths and CSV
npm run dev           # against the real Firebase project
npm run build         # production build in dist/
```

Local testing against the Firebase emulators (Auth on 9099, Firestore on 8085):

```sh
npm run emulators     # terminal 1
npm run dev:emu       # terminal 2; in the browser console: __testSignIn()
```

The emulators need Java 21+ with the current `firebase-tools`, or `npx firebase-tools@13` with Java 17.

## Deploy

```sh
npx firebase-tools deploy --only firestore:rules
npm run build && npx firebase-tools deploy --only hosting
```
