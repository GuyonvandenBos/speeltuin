# Pasboord

My own card wallet for iPhone: scan a card once, show it at the till in two taps.. Everything stays on the phone.

**Status:** phase 1 is built and being tested on an iPhone. Phase 2 adds checklists for cards you must not forget; phase 3 reads NFC cards.

- Change the name in `src/config/app-name.json`. Leave the `slug` in `app.config.ts` alone, or your cards seem to disappear.
- Runs in Expo Go with SDK 58. No packages that need a paid Apple account before phase 3.
- `npm test` draws every barcode type as the app does and reads it back with a second library.
- `npm run typecheck` checks the types.
- `node scripts/build-photo-reader.mjs` rebuilds the offline page that finds barcodes in photos. Needed after updating zxing-wasm.

This repo is public, so never commit real cards or backups.
