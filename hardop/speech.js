/* The language of the app, "en" or "nl". L picks the right text. */
let LANG = "en";
const L = (en, nl) => LANG === "nl" ? nl : en;
/* Measuring a talk. Pure functions, so they can be tested without a microphone. */
const WORDS = {
  en: { fill: ["um", "umm", "uh", "uhm", "erm", "you know", "i mean", "sort of", "kind of", "basically", "literally"], soft: ["sorry", "maybe", "i guess", "probably", "just"] },
  nl: { fill: ["eh", "ehm", "uh", "uhm", "um", "zeg maar", "weet je", "eigenlijk", "gewoon", "ofzo"], soft: ["sorry", "misschien", "ik denk", "een beetje", "even"] },
};
/* Finds whole words or phrases. Returns [{ i, n, type }] with positions in the text. */
function findWords(text, lang) {
  const hits = [];
  for (const type of ["fill", "soft"]) for (const w of WORDS[lang][type]) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}'’])${w.replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}'’])`, "giu");
    for (const m of text.matchAll(re)) hits.push({ i: m.index, n: m[0].length, type });
  }
  return hits.sort((a, b) => a.i - b.i);
}
const countWords = t => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
/* levels: [seconds, loudness] samples. Returns null when there was nothing to hear. */
function measureSound(levels) {
  if (levels.length < 20) return null;
  const s = levels.map(l => l[1]).sort((a, b) => a - b), low = s[Math.floor(s.length * .1)], high = s[Math.floor(s.length * .9)];
  if (high < .006) return null;
  const cut = high / Math.max(low, 1e-5) < 2 ? 0 : low + (high - low) * .2; // no clear quiet parts: count it all as talking
  const on = levels.filter(l => l[1] > cut);
  if (!on.length) return null;
  const first = on[0][0], last = on[on.length - 1][0];
  let talk = 0, long = 0, pauses = 0, prev = first;
  for (const [t] of on) { const gap = t - prev; if (gap > .35) { if (gap >= 1) pauses++; long = Math.max(long, gap); } else talk += gap; prev = t; }
  const third = Math.floor(on.length / 3), avg = a => a.reduce((n, l) => n + l[1], 0) / a.length;
  return { start: first, span: last - first, talk, long, pauses, fade: third > 10 ? avg(on.slice(-third)) / avg(on.slice(0, third)) : 1 };
}
/* One thing that went well and one thing to try. No invented scores. */
function feedback({ secs, sound, text, lang }) {
  const good = [], next = [], words = text ? countWords(text) : 0;
  const hits = text ? findWords(text, lang) : [], fill = hits.filter(h => h.type === "fill").length, soft = hits.filter(h => h.type === "soft").length;
  const wpm = words >= 25 && sound && sound.span > 10 ? Math.round(words / sound.span * 60) : null;
  if (sound) {
    if (sound.start < 2.5) good.push(L("You started straight away. No long run-up.", "Je begon meteen. Geen lange aanloop.")); else if (sound.start > 5) next.push(L(`You waited ${Math.round(sound.start)} seconds before starting. Begin with the first thing that comes to mind, even if it isn't perfect.`, `Je wachtte ${Math.round(sound.start)} seconden voor je begon. Begin met het eerste wat in je opkomt, ook als het niet perfect is.`));
    if (sound.fade < .6) next.push(L("Your voice got softer towards the end. Keep the last sentence as loud as the first.", "Je stem werd zachter tegen het eind. Zeg je laatste zin net zo hard als je eerste.")); else if (sound.fade > .85 && sound.talk > 15) good.push(L("Your volume held up to the end.", "Je bleef tot het eind goed hoorbaar."));
    if (sound.pauses >= 2 && sound.long < 5) good.push(L("You used pauses. That gives people time to follow you.", "Je gebruikte pauzes. Zo kunnen mensen je goed volgen."));
    if (sound.long >= 5) next.push(L(`Your longest silence was ${Math.round(sound.long)} seconds. When you get stuck, repeat your last point in other words.`, `Je langste stilte was ${Math.round(sound.long)} seconden. Loop je vast? Zeg dan je laatste punt nog eens in andere woorden.`));
    if (sound.talk > 25 && sound.pauses === 0) next.push(L("You hardly paused. Take one full breath after each point.", "Je nam bijna geen pauze. Haal na elk punt één keer rustig adem."));
  }
  if (words >= 25) {
    if (fill / words > .05) next.push(L(`${fill} filler words. Swap one of them for a silence. It sounds surer than it feels.`, `${fill} stopwoordjes. Ruil er eentje in voor een stilte. Dat klinkt zekerder dan het voelt.`)); else if (fill <= 1) good.push(L("Hardly any filler words.", "Bijna geen stopwoordjes."));
    if (soft >= 3) next.push(L(`You softened what you said ${soft} times (words like "${lang === "nl" ? "misschien" : "maybe"}" or "sorry"). Try one sentence without.`, `Je zwakte ${soft} keer af wat je zei (met woorden als "${lang === "nl" ? "misschien" : "maybe"}" of "sorry"). Probeer één zin zonder.`));
  }
  if (secs >= 55) good.push(L("You kept going for a full minute. That's harder than it sounds.", "Je hield het een hele minuut vol. Dat is lastiger dan het klinkt."));
  if (!good.length) good.push(L("You did it out loud. That's the part most people skip.", "Je deed het hardop. Dat is het deel dat de meeste mensen overslaan."));
  if (!next.length) next.push(L("Same topic again, but start with your main point and end by repeating it.", "Nog eens dit onderwerp, maar begin met je belangrijkste punt en herhaal dat aan het eind."));
  return { words, fill, soft, wpm, good: good[0], next: next[0], hits };
}
if (typeof module !== "undefined") module.exports = { findWords, countWords, measureSound, feedback };
