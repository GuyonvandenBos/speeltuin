/* The game around the practice: a silent town you bring back to life, a monster every week, and three goals a day. */
const BOSS_HP = 120, BOSS_PRIZE = 60;
/* Every week another one of the voices that keep people quiet. [name, what it says, how it leaves, colour, dark colour] */
const BOSSES = [
  ["The What-If", "What if they laugh? What if you trip? What if, what if …", "It ran out of ifs.", "#7d8aa8", "#59657f"],
  ["The Tomorrow", "Not today. You'll feel much readier tomorrow.", "Turns out today was fine.", "#8f7fb0", "#695b8a"],
  ["The Mind Reader", "I know exactly what they think of you.", "It had been guessing all along.", "#6f9a96", "#4f7571"],
  ["The Replay", "Let's look at that one awkward moment again.", "Someone finally pressed stop.", "#a77f8f", "#80596a"],
  ["The Perfectionist", "Only speak if it comes out perfectly.", "It left a typo in its goodbye letter.", "#9a8f6a", "#746a49"],
  ["The Shrinker", "Don't take up so much space.", "It got smaller and smaller, until pop.", "#7f8f72", "#5d6b52"],
  ["The Comparer", "Look how easily everyone else does this.", "It went off to compare itself with a lamp.", "#7a93b5", "#566c8c"],
  ["The Excuse", "You have a cold coming on. Better stay home.", "It had to leave suddenly. Something with its aunt.", "#a08874", "#776150"],
];
/* The monster: a wobbly fog cloud with a finger on its lips. hurt = 0 to 1. */
function monster(i, hurt) {
  const [, , , f, d] = BOSSES[i], s = 1 - hurt * .35, tired = hurt > .5;
  return `<svg viewBox="-100 -112 200 190" aria-hidden="true"><ellipse cy="68" rx="${66 * s}" ry="8" fill="${INK}" opacity=".18"/><g class="ooze" style="transform-origin:0 68px"><g transform="translate(0 ${20 * (1 - s) * 2}) scale(${s})">
  <path d="M-72 52C-100 34-92-6-66-14C-74-60-28-92 2-74C34-96 82-60 68-18C98-6 98 38 72 52C62 74 44 50 28 62C12 76-6 54-24 64C-42 74-60 72-72 52Z" fill="${f}"/>
  <path d="M-88 22Q-10 50 90 6C94 30 88 46 72 52C62 74 44 50 28 62C12 76-6 54-24 64C-42 74-60 72-72 52Q-88 40-88 22Z" fill="${d}" opacity=".6"/>
  ${[-26, 26].map(x => `<ellipse cx="${x}" cy="-18" rx="16" ry="${tired ? 13 : 17}" fill="#fff"/>${mv("look", `<circle cx="${x}" cy="${tired ? -12 : -16}" r="7" fill="${INK}"/>`)}<path d="M${x - 18}-${tired ? 26 : 30}Q${x}-${tired ? 40 : 46} ${x + 18}-${tired ? 26 : 30}L${x + 18}-${tired ? 18 : 24}Q${x}-${tired ? 26 : 30} ${x - 18}-${tired ? 18 : 24}Z" fill="${d}"/>`).join("")}
  ${tired ? line("M-14 24Q0 12 14 24") : line("M-12 20H12") + `<path d="M34 58Q30 26 6 14" stroke="${d}" stroke-width="15" fill="none" stroke-linecap="round"/>`}
  ${hurt > .25 ? '<g transform="translate(-54 -44) rotate(-20)"><rect x="-15" y="-6" width="30" height="12" rx="6" fill="#ffd9b0"/><circle r="2" fill="#c98052"/></g>' : ""}</g></g></svg>`;
}

/* Buildings: [id, name, price, x, y, scale, what it brings back, drawing with its base at 0,0] */
const windows = (xs, ys, w, h, f = "#ffe9a8") => ys.map(y => xs.map(x => box(x, y, w, h, f, 2)).join("")).join("");
const smoke = (x, y, f = "#f4e6e0") => [0, 1.3, 2.6].map(w => mv("puff", disc(x, y, 6, f), x, y, w)).join("");
const TOWN = [
  ["lamp", "Street lamp", 20, 36, 402, 1, "The hum of light in the evening", () => box(-3, -92, 6, 92, INK) + box(-12, -4, 24, 5, INK, 2) + mv("glow", '<circle cy="-98" r="28" fill="#ffe9a8"/>', 0, -98) + `<path d="M-13-92H13L9-114H-9Z" fill="#ffd23f"/><path d="M-12-114H12L0-124Z" fill="${INK}"/>`],
  ["bench", "Bench", 30, 112, 412, 1, "Two people who start talking", () => box(-34, -34, 68, 8, "#c47a45", 3) + box(-34, -22, 68, 8, "#a65f36", 3) + box(-28, -34, 5, 34, INK) + box(23, -34, 5, 34, INK)],
  ["tree", "Old oak", 45, 364, 408, 1, "Birds, every morning at six", () => tree(0, 0, 1.15) + mv("fly", `<g>${mv("flap2", line("M6-104q6-8 12 0q6-8 12 0", INK, 2.5), 18, -104)}</g>`)],
  ["bakery", "Bakery", 60, 66, 306, 1, "\"Good morning! The usual?\"", () => box(-44, -72, 88, 72, "#ffb48a", 3) + `<path d="M-52-72H52L42-94H-42Z" fill="#c4452f"/>` + box(20, -108, 12, 24, "#8a4b32", 2) + smoke(26, -112) + box(-36, -46, 40, 30, "#fff3cf", 3) + box(14, -44, 20, 44, "#8a4b32", 3) + [0, 1, 2, 3].map(i => `<path d="M${-44 + i * 22}-72h22v8a11 11 0 0 1-22 0Z" fill="${i % 2 ? "#fff" : "#e2503a"}"/>`).join("") + `<ellipse cx="-16" cy="-24" rx="13" ry="6" fill="#c98052"/>`],
  ["fountain", "Fountain", 80, 200, 312, 1, "Splashing, and children who can't resist", () => `<ellipse cy="-6" rx="50" ry="13" fill="#8c98a5"/><ellipse cy="-10" rx="43" ry="9" fill="#7fd0f2"/>` + box(-5, -46, 10, 38, "#aab4bf") + `<ellipse cy="-46" rx="21" ry="6" fill="#8c98a5"/>` + mv("splash", line("M0-50Q-6-78-20-50M0-50Q6-78 20-50M0-50V-74", "#bfeaff", 4), 0, -48) + [[-20, 0], [20, .5], [-9, .9], [9, 1.3]].map(([x, w]) => mv("drop", disc(x, -46, 2.6, "#e4f7ff"), 0, 0, w)).join("")],
  ["cafe", "Café", 100, 336, 306, 1, "Cups, laughter, somebody's birthday", () => box(-46, -80, 92, 80, "#8fd1c4", 3) + box(-46, -90, 92, 12, "#2f6f68", 3) + windows([-36, -6], [-52], 24, 30, "#fff3cf") + box(24, -48, 16, 48, "#2f6f68", 2) + `<path d="M-12-122h20v10a10 10 0 0 1-20 0Z" fill="#fff"/><path d="M8-119q9 2 0 9" stroke="#fff" stroke-width="3" fill="none"/>` + box(-4, -102, 4, 12, INK) + smoke(-2, -128, "#fff")],
  ["stand", "Bandstand", 130, 238, 418, 1, "A trumpet player who practises too", () => box(-44, -12, 88, 12, "#e6a066", 2) + [-38, -14, 10, 34].map(x => box(x, -58, 4, 46, "#fff")).join("") + `<path d="M-52-56Q0-104 52-56Z" fill="#ff4f8b"/><path d="M-18-56Q-10-84 0-80Q10-84 18-56Z" fill="#ff9dc0"/>` + disc(0, -84, 5, "#ffd23f") + [[-22, 0, "#1f1016"], [6, 1.1, "#2f5bff"], [26, 2.1, "#8a5cf6"]].map(([x, w, f]) => mv("tune", `<ellipse cx="${x}" cy="-88" rx="5" ry="4" fill="${f}"/><path d="M${x + 4}-88v-17l8 4" stroke="${f}" stroke-width="2.5" fill="none"/>`, x, -88, w)).join("")],
  ["cinema", "Cinema", 160, 70, 204, 1, "Popcorn and whispering in row nine", () => box(-46, -92, 92, 92, "#6a3bd6", 3) + box(-52, -54, 104, 18, "#fff3cf", 3) + [-40, -24, -8, 8, 24, 40].map((x, i) => disc(x, -45, 4, "#ff7a59") + mv("flick", disc(x, -45, 4.5, "#ffd23f"), 0, 0, i % 2 * 1.5)).join("") + box(-20, -34, 40, 34, "#2b1b52", 2) + box(-9, -128, 18, 66, "#ff4f8b", 3) + `<path d="M-4-108L6-101L-4-94Z" fill="#fff"/>`],
  ["balloon", "Hot-air balloon", 190, 118, 92, 1, "\"Can you hear me down there?\"", () => mv("float", `<path d="M0 0C-20-18-34-34-34-52A34 34 0 0 1 34-52C34-34 20-18 0 0Z" fill="#ff7a59"/><path d="M0 0C-9-20-14-36-14-52Q-12-82 0-86Q12-82 14-52C14-36 9-20 0 0Z" fill="#ffd23f"/>` + line("M-7-8L-6 6M7-8L6 6", INK, 1.5) + box(-9, 5, 18, 13, "#a65f36", 3))],
  ["clock", "Clock tower", 220, 200, 206, 1, "The bell, right on time at last", () => box(-24, -122, 48, 122, "#d98a5b", 2) + `<path d="M-30-122H30L0-162Z" fill="#1e3fc4"/>` + disc(0, -98, 17, "#fff") + mv("spin fast", line("M0-98V-109", INK, 3), 0, -98) + mv("spin", line("M0-98L8-94", INK, 3), 0, -98) + windows([-12, 4], [-66, -44], 8, 13) + `<path d="M-9 0V-18a9 9 0 0 1 18 0V0Z" fill="#8a4b32"/>`],
  ["wheel", "Ferris wheel", 270, 332, 204, 1, "Screaming, but the fun kind", () => line("M-26 0L0-72L26 0", INK, 5) + `<circle cy="-72" r="52" fill="none" stroke="#ff4f8b" stroke-width="5"/>` + mv("spin", [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4, x = Math.cos(a) * 52, y = -72 + Math.sin(a) * 52; return line(`M0-72L${x.toFixed(1)} ${y.toFixed(1)}`, "#ffb0d3", 2) + mv("spin back", box((x - 8).toFixed(1), (y - 2).toFixed(1), 16, 13, ["#ffd23f", "#2f5bff", "#fff", "#8a5cf6"][i % 4], 4), x.toFixed(1), y.toFixed(1)); }).join(""), 0, -72) + disc(0, -72, 6, INK)],
  ["fire", "Fireworks", 320, 262, 60, 1, "The whole town, out loud", () => [[0, 0, 34, "#ffd23f"], [54, 26, 24, "#ff4f8b"], [-40, 30, 20, "#7ff0c4"]].map(([x, y, r, f], n) => mv("burst", Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, c = Math.cos(a), s = Math.sin(a); return line(`M${(x + c * r * .4).toFixed(1)} ${(y + s * r * .4).toFixed(1)}L${(x + c * r).toFixed(1)} ${(y + s * r).toFixed(1)}`, f, 3.5); }).join(""), x, y, n * .9)).join("")],
].map(([id, name, price, x, y, s, sound, art]) => ({ id, name, price, x, y, s, sound, art }));
/* People move in after 1, 4, 7 and 10 buildings. */
const PEOPLE = [["mello", 152, 372, 1], ["bolt", 290, 352, 4], ["flo", 116, 346, 7], ["tor", 318, 432, 10]];
const SKIES = [["#1a1a3c", "#26284a", "#30335a"], ["#3a2d63", "#40406e", "#4c4f80"], ["#e58a86", "#7d8f7c", "#92806f"], ["#ffc9a3", "#7fbf8a", "#d3b08c"], ["#a9e0ff", "#7fcf93", "#ecd2a4"]];
function townScene(owned) {
  const n = owned.length, k = Math.min(4, Math.floor(n / 2.5)), [sky, land, road] = SKIES[k], has = id => owned.includes(id);
  const stars = k < 2 ? [[40, 40], [90, 90], [150, 30], [230, 100], [300, 28], [366, 74], [190, 62]].map(([x, y]) => mv("flick", disc(x, y, 1.8, "#fff"), 0, 0, x % 3)).join("") : "";
  return `<svg class="town" viewBox="0 0 400 450" role="img" aria-label="${L(`Your town, ${n} of ${TOWN.length} places awake`, `Je dorp, ${n} van ${TOWN.length} plekken wakker`)}"><rect width="400" height="450" fill="${sky}"/>${stars}${k < 2 ? disc(352, 44, 17, "#f3ecd0") : disc(48, 50, 20, "#fff3b8") + cloud(318, 38, .8)}
  <path d="M0 176Q100 142 210 166T400 150V450H0Z" fill="${land}"/><path d="M0 216Q200 196 400 214V236Q200 218 0 238ZM0 322Q200 306 400 322V348Q200 332 0 350ZM182 214H218L226 326H174Z" fill="${road}"/>
  ${TOWN.filter(t => !has(t.id) && !["balloon", "fire"].includes(t.id)).map(t => `<ellipse cx="${t.x}" cy="${t.y - 4}" rx="30" ry="9" fill="#000" opacity=".13"/><ellipse cx="${t.x}" cy="${t.y - 4}" rx="30" ry="9" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-dasharray="5 6"/>`).join("")}
  ${[...TOWN.filter(t => has(t.id)).map(t => [t.y, `<g transform="translate(${t.x} ${t.y}) scale(${t.s})">${t.art()}</g>`]), ...PEOPLE.filter(p => n >= p[3]).map(([w, x, y]) => [y, mv("stroll", character(w, "happy", x, y, .34), x, y, x % 11)])].sort((a, b) => a[0] - b[0]).map(x => x[1]).join("")}</svg>`;
}
const townIcon = t => `<svg viewBox="-60 -${t.id === "fire" ? 50 : t.id === "clock" ? 166 : 130} 120 ${t.id === "fire" ? 110 : t.id === "clock" ? 172 : 136}" aria-hidden="true">${t.art()}</svg>`;
const NOTE = '<svg class="note" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ffd23f" stroke="#1f1016" stroke-width="2"/><path d="M10 16.500V7l6-1.500V14" fill="none" stroke="#1f1016" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8.3" cy="16.3" r="2.2" fill="#1f1016"/><circle cx="14.3" cy="14.3" r="2.2" fill="#1f1016"/></svg>';
const chestArt = open => `<svg viewBox="0 0 120 100" aria-hidden="true">${open ? '<path d="M60 48L24 4M60 48L60-4M60 48L96 4" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/>' : ""}<g ${open ? 'transform="rotate(-14 16 46)"' : ""}><path d="M14 48V36Q14 18 34 18H86Q106 18 106 36V48Z" fill="#2f5bff"/><path d="M52 18H68V48H52Z" fill="#ffd23f"/></g>${box(14, 48, 92, 42, "#1e3fc4", 6)}${box(52, 48, 16, 42, "#e8a917")}${box(48, 44, 24, 20, "#ffd23f", 5)}${box(57, 51, 6, 8, INK, 3)}</svg>`;

/* Three goals a day, the same for the whole day. a = what was done today. */
const dayNumber = d => { const [y, m, n] = d.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, n) / 864e5); };
const GOALS = { q: ["Go on a quest", a => a.q, 1], l: ["Finish a lesson", a => a.l, 1], c: ["Play a practice chat", a => a.c, 1], t: ["Talk out loud", a => a.t, 1], n: ["Do three things in total", a => a.q + a.l + a.c + a.t, 3] };
function goalsFor(d, a) {
  const pair = ["lt", "cn", "tc", "ln", "tn", "lc"][dayNumber(d) % 6];
  return ["q", ...pair].map(k => { const [text, f, need] = GOALS[k], n = Math.min(f(a), need); return { text, n, need, done: n >= need }; });
}
const chestSize = (d, streakDays) => 25 + (dayNumber(d) * 7919) % 21 + Math.min(streakDays, 20);
const weekOf = d => shift(d, -((dayNumber(d) + 3) % 7)); // the Monday of that week
const bossOf = week => Math.floor((dayNumber(week) + 3) / 7) % BOSSES.length;
