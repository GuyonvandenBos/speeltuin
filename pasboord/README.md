# Pasboord

My own card wallet for iPhone: scan a card once, show it at the till in two taps. Every card flies an international maritime signal flag. Everything stays on the phone.

**Status:** style preview of phase 1. The home screen and the open card work with made-up cards. Adding cards comes next.

- Change the name in `src/config/app-name.json`. Leave the `slug` in `app.config.ts` alone, or your cards seem to disappear.
- Runs in Expo Go with SDK 58. No packages that need a paid Apple account before phase 3.
- `npm test` draws every barcode type as the app does and reads it back with a second library.
- `npm run typecheck` checks the types.

Flag shapes come from [signal-flag-images](https://github.com/signal-flags/signal-flag-images) (public domain). This repo is public, so never commit real cards or backups.
