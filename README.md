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

## Phase 2a: service log

- Log each service or repair: odometer, date, type (scheduled service, repair, other), the parts and jobs
  (part, what was done: replaced, checked, adjusted, cleaned, topped up, repaired; optional cost), labour,
  total paid, workshop and notes. Total follows parts + labour unless typed in.
- Service tab: history of visits, and a parts view with the last time each part was replaced or worked on,
  and km and days since.
- Stats: running cost per km = fuel per km (full-tank method) + service per km (service spend over all km
  on record); monthly fuel and service spend; repair share of service spend.
- Service CSV export (one row per visit, parts in one cell); JSON export holds fills and services.

## Phase 2b: personal care reminders

- The rider's own routine checks between service-centre visits (chain clean & lube, tyre pressure, oil
  level, brakes, lights, battery, cables, washing), separate from the service log.
- Each task has an interval in km and/or days; whichever comes first makes it due. It shows as soon at 85%
  of the interval. A task starts counting from its first Done.
- Done records the date and odometer (optional for day-only tasks) and keeps the last 20 in the task.
  A Done with a higher odometer also updates the current reading.
- Suggested tasks on first use; all names and intervals are editable. Due tasks show on the Fills tab and
  as a dot on the Service tab. Reminders appear when the app is opened; there are no push notifications,
  which would need a paid server on Firebase.

## Expenses

- Expenses tab: everything besides fuel and service visits, by category: supplies (chain cleaner, lube),
  insurance, tax & documents, tyres & parts bought outside, wash/parking/tolls, fines, accessories, riding
  gear, and the purchase price once. "Buy again" chips repeat a recent purchase in one tap.
- Care reminders include insurance and PUC renewal; a Done can carry what it cost, which is saved as an
  expense.
- Running cost per km counts fuel, service and the other running expenses; accessories, gear and the
  purchase are shown separately, and the purchase only in the cost of ownership.
- Access: only accounts listed under /allowlist/{uid} in Firestore get in. Add your uid there (console or
  admin API) before deploying the rules.

## Total cost report

- Stats → Total cost: total recorded spend since the first record, fuel and service, per month and per km.
- Split by category (fuel, parts, consumables, labour), running total over time, spend by year, every
  service visit with km and cost since the one before, the biggest service expenses and every expense line.
- An estimate of fuel before logging began, from 0 km, using measured mileage (or 35 km/L until there is
  one) and the average price paid; shown separately from the recorded total.
- Download every expense line as CSV; print or save the report as PDF.

## Stack

| Part | Choice |
|---|---|
| App | Vue 3 + Vite, `vite-plugin-pwa` |
| Data | Cloud Firestore with its persistent IndexedDB cache (works offline, syncs when online) |
| Sign-in | Firebase Auth, Google |
| Hosting | Firebase Hosting (`dist/`) |

Data lives at `users/{uid}/vehicles/{id}`, `users/{uid}/fuel_entries/{id}`, `users/{uid}/services/{id}` and
`users/{uid}/care_tasks/{id}`
(each record carries `vehicleId`). `firestore.rules` lets a signed-in user read and write only their own documents, and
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
