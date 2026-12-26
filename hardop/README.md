# Hardop

A free trainer for social confidence, for phone and computer. "Hardop" is Dutch for "out loud". In Dutch and English. No account, no paywall, no tracking.

Play: https://guyonvandenbos.github.io/speeltuin/hardop/

On a phone, open the link and choose **Add to Home Screen**. After the first visit it also works offline.

## What's in it

| Part | What you do |
| --- | --- |
| **Today** | One real-life quest a day (54 in five sizes). You guess how hard it will be, do it, and compare. Quests grow or shrink with you. |
| **Learn** | 4 courses, 24 short illustrated lessons and 8 missions. Each lesson ends in a quiz that gets harder or easier with your answers. Older lessons come back after 1, 3, 7, 16 and 35 days, sooner if you missed something. |
| **Practice: talk** | Talk about a topic for 30 seconds to 2 minutes, listen back, and get one thing to keep and one to try. |
| **Practice: chats** | 8 awkward conversations with a reaction and feedback on every answer, then write your own version. |
| **Town** | A town that has gone silent. Practice earns notes, and notes wake up 12 places one by one. |
| **You** | Card with four skills and four tiers, fear against reality, streak with rest days, badges, diary. |

## The calling route

https://guyonvandenbos.github.io/speeltuin/hardop/bellen/ is a separate page, in Dutch, for people who put off phone calls. Four steps, from a recorded message to the call that matters, each with an opening line, a smaller step for who doesn't dare yet, and a fear score before and after. It opens at step 1 with no account, and keeps its own data (`hardop-bellen-v1`) on the device. Scores only leave the device through the share button. Test: `node tools/test-bellen.js`.

## The game

- **Three goals a day** open a chest with 25 to 45 notes, plus up to 20 for your streak.
- **A monster every week**, eight in total, each one a voice that keeps people quiet. Everything you practise weakens it.
- **App lock (iPhone):** a website can't block apps, so this uses Apple's Shortcuts app. An automation sends you back to the home screen when you open a chosen app, unless `hardop.txt` holds today's date. The **Unlock my apps** button writes that date after your first exercise. The steps are in the app. It is a nudge, not a real block: you can turn the automation off, and Android has no equivalent.
- **Movement:** characters, places and the town are animated with CSS. Tap a character and it jumps. It all stands still when the device asks for reduced motion.

There is also a breathing exercise ("I'm nervous"), a daily calendar reminder, and backup and restore.

## Background

The idea comes from [Unmute: Become Confident](https://apps.apple.com/us/app/unmute-become-confident/id6827299481), a paid iPhone app with quests, lessons and speaking practice. Hardop does the same kind of job but shares nothing with it: the name, characters, drawings, texts and code were made for this project. The guess-and-compare step and the sources are listed in the app under Learn.

## Privacy

- Everyone who opens the link has their own profile, because it exists only on their own device. No login needed. People who share one browser on one device do share a profile.
- Everything is saved in your own browser (`localStorage`, key `hardop-v1`). Your name, diary, fears, scores and progress never leave the device.
- Messages are off by default. When someone turns them on, a small server (see below) stores the push address of that device, the chosen time, the time zone, the language and the last day of practice. Turning messages off erases it, and so does 60 days without opening the app.
- Recordings are never saved. They are gone when you close the screen.
- The transcript is off by default. It uses the browser's speech recognition, and some browsers send the sound to Google or Apple for that.
- Fonts load from Google Fonts.

## The calling trial

`proef/` is a trial for the owner, not linked from the app or the calling route: a phone call with an AI that plays a bike shop. It runs on Groq's free tier with the visitor's own key, which stays on their device and only goes to Groq. The voice is the phone's own. Test with `node tools/test-proef.js sentence.wav`, a recording that ends in a few seconds of silence.

## Messages

`push.js` (app), `sw.js` (shows the message) and `server/` (a Cloudflare Worker with one SQLite Durable Object and its alarm, so no cron trigger or separate database). At most one message a day, and none on a day someone has already practised. On an iPhone it needs iOS 16.4 and Hardop on the home screen.

The signing key exists only as the secret `VAPID` on Cloudflare: JSON with `x`, `y` and `d` of a P-256 key. Its public half is `PUSH_KEY` in `push.js`. A new key means everyone has to turn messages on again. Deploy with `npx wrangler deploy` in `server/`. Test with `node tools/test-push.js`.

## Limits

- Feedback on a talk comes from simple measurements (pauses, volume, pace, filler words), not from AI, so it can't judge what you say.
- Browsers often leave "um" and "uh" out of a transcript, and some phones can't record and transcribe at once.
- It's practice, not therapy.

## Code

Plain HTML, CSS and JavaScript, no build step. `content.js` holds the lessons, quests and chats, `content.nl.js` the same in Dutch, `quiz.js` the quiz questions in both languages and the rules for which one comes next. Short texts on screen are written as `L("English", "Nederlands")`. `art.js` holds the drawings, `speech.js` the measuring, `game.js` the town, monsters and goals, `app.js` the rest.

```sh
python3 -m http.server 8000     # then open http://localhost:8000
node tools/test.js              # full test in a real browser, needs Playwright
```

When you change files, raise the number in `CACHE` in `sw.js`.
