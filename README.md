# Speeltuin

A place for small experiments and side projects. Each project lives in its own folder and runs on its own.

| Project | What it is |
| --- | --- |
| [lightstrings](lightstrings/) | An air harp made of light: swipe through glowing strings to pluck them, or play with your hands via webcam. ([play](https://guyonvandenbos.github.io/speeltuin/lightstrings/)) |
| [vr-instrumenten](vr-instrumenten/PLAN.md) | Plan: a VR game to play guitar, piano, drums and more with your hands (Quest, WebXR). |
| [vr-instrumenten/lichtsnaren](vr-instrumenten/lichtsnaren/) | Step 1: Lightstrings in VR, with 3D hand tracking on Meta Quest. ([play](https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/lichtsnaren/)) |
| [vr-instrumenten/gitaar](vr-instrumenten/gitaar/) | Step 2: a guitar in VR. Fretting hand picks chords on the neck, the other hand strums. ([play](https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/gitaar/)) |
| [vr-instrumenten/piano](vr-instrumenten/piano/) | Step 3: a three-octave piano in VR, played with all ten fingers. ([play](https://guyonvandenbos.github.io/speeltuin/vr-instrumenten/piano/)) |
| [hardop](hardop/) | A free trainer for social confidence: daily quests, short lessons, practice chats and speaking exercises. ([open](https://guyonvandenbos.github.io/speeltuin/hardop/)) |
| [tradingfloor](tradingfloor/) | Five paper-trading desks and six agents on real crypto prices, with a random monkey as control group. Pretend money, honest scores. ([open](https://guyonvandenbos.github.io/speeltuin/tradingfloor/)) |
| [listen-along](listen-along/) | Play a whole song out loud and let Claude follow along through your phone, without recording it. ([open](https://guyonvandenbos.github.io/speeltuin/listen-along/)) |
| [pasboord](pasboord/) | A card wallet app for iPhone: scan a card once, show it at the till in two taps. Runs in Expo Go. |
| [ets2-kaart](ets2-kaart/) | Shows which roads you still have to discover in Euro Truck Simulator 2, straight from your save. Runs on your own PC, in Dutch. |
| [wavemarrow-hq](wavemarrow-hq/) | Wavemarrow HQ: het hoofdkwartier van Wavemarrow, met een AI-cofounder die leads, pitches, demo-sites, content, offertes en het groeiplan bijhoudt. ([open](https://guyonvandenbos.github.io/speeltuin/wavemarrow-hq/)) |

De Wavemarrow-website en de Instagram-posts staan in de privérepo van Wavemarrow. Hier blijven alleen de demo's en de online versie van HQ, omdat die op GitHub Pages draaien.

## Ears for Claude Code

[`.claude/skills/ears`](.claude/skills/ears/SKILL.md) lets Claude Code listen to music from a link or a file. For a Spotify link it hears the open 30-second preview that Apple publishes. It measures tempo, key, chords and drops, recognises genre, instruments and mood, and draws the song as a picture. Everything runs on the machine itself; no other AI service is involved.

Try it with `python3 .claude/skills/ears/scripts/listen.py "<link or file>"`, and test it with `--self-test`.

## Guard for Claude Code

[`.claude/hooks/guard.js`](.claude/hooks/guard.js) checks every shell command and every Cloudflare connector action before Claude Code runs it in this repo.

- **Blocked:** wiping the project, home folder or `.git`, force-pushing, `wrangler delete` (it would erase everything stored by `hardop-push`), dropping a whole database.
- **Asks first:** other `rm -r`, `git reset --hard`, `git clean`, deleting branches or stashes, dropping or emptying tables, changing or deleting Cloudflare secrets, `DELETE` requests to online services.

It catches accidents; it is not a sandbox, and it does not look inside scripts or at other connectors. Test with `node .claude/hooks/test-guard.js`.
