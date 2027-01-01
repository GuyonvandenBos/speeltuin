# Pasboord

My own card wallet for iPhone: scan a card once, show it at the till in two taps.. Everything stays on the phone.

**Status:** finished for daily use: cards, and checklists with reminders for what you must not forget. Runs in Expo Go, without a paid account.

**No NFC.** Reading cards by tapping them was planned, but dropped in January 2027. A free NFC app on the iPhone could not read the two cards that were tried (a school card and a public transport card), and it would need a paid Apple developer account of 99 USD a year.

- Change the name in `src/config/app-name.json`. Leave the `slug` in `app.config.ts` alone, or your cards seem to disappear.
- Runs in Expo Go with SDK 58. Keep it that way: no packages that Expo Go does not include.
- `npm test` draws every barcode type as the app does and reads it back with a second library.
- `npm run typecheck` checks the types.
- `node scripts/build-photo-reader.mjs` rebuilds the offline page that finds barcodes in photos. Needed after updating zxing-wasm.

This repo is public, so never commit real cards or backups.
