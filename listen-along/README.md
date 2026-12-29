# Listen along

Claude can't get the sound out of Spotify, but your phone can hear it. Play a song out loud on another device, and this page follows along through the microphone. At the end you get a small text file to send to Claude, which reads it with the [ears](../.claude/skills/ears/SKILL.md).

**The song is not recorded.** Each bit of sound is measured and forgotten. What stays, on your device until you send it:

- the loudness of the low sounds and how much starts, 94 times a second (for the beat);
- the loudness of 48 bands from low to high, the 12 notes, and the low, total and high loudness, about 5 times a second.

That is enough for the tempo, key, rough chords, drops and a picture of the song, but not to play it back as music.

`notes.js` does the measuring and `listen.js` runs the page. There is no server and nothing to build. The microphone only works over https or on localhost: `python3 -m http.server`, then open `/listen-along/`. The tests are part of the ears: `python3 .claude/skills/ears/scripts/listen.py --self-test`.
