/* Drawings: four speech-bubble characters and seven simple places. All SVG, no image files. */
let uid = 0;
/* Wraps a drawing in a moving group. kind = a class in style.css, (x, y) = the point it turns or grows from, wait = seconds out of step. */
const mv = (kind, inner, x = 0, y = 0, wait = 0) => `<g class="mv ${kind}" style="transform-origin:${x}px ${y}px;animation-delay:-${wait}s">${inner}</g>`;
const INK = "#1f1016";
const starPath = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => {
  const a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1;
  return `${i ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
}).join("") + "Z";
const CAST = {
  bolt: { fill: "#2f5bff", dark: "#1e3fc4", d: starPath(11, 58, 45), tail: "M22 34L58 62L40 18Z" },
  mello: { fill: "#ffd23f", dark: "#e8a917", d: "M-34 40C-62 40-66 6-46-4C-58-32-26-54-6-40C10-60 46-46 40-18C68-14 64 34 36 38C24 52-22 52-34 40Z", tail: "M20 34L56 62L42 20Z" },
  flo: { fill: "#ff4f8b", dark: "#d62f69", d: "M0 52C-34 34-60 6-54-22C-48-50-14-54 0-30C14-54 48-50 54-22C60 6 34 34 0 52Z", tail: "M18 30L56 58L40 12Z" },
  tor: { fill: "#8a5cf6", dark: "#6a3bd6", d: "M-30-48H30Q48-48 48-30V28Q48 46 30 46H-30Q-48 46-48 28V-30Q-48-48-30-48Z", tail: "M16 40L56 64L46 20Z" },
};
const SKILL_CAST = { c: "bolt", w: "mello", s: "flo", p: "tor" };
const line = (d, c = INK, w = 6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const MOUTH = {
  happy: `<path d="M-14 14Q0 34 14 14Z" fill="${INK}"/><path d="M-7 21Q0 28 7 21Q0 17-7 21Z" fill="#ff8f7d"/>`,
  talk: `<ellipse cx="0" cy="20" rx="9" ry="10" fill="${INK}"/><ellipse cx="0" cy="25" rx="5" ry="4" fill="#ff8f7d"/>`,
  calm: line("M-10 17Q0 24 10 17", INK, 5),
  shy: line("M-7 19H7", INK, 5),
  worry: line("M-12 22Q-6 14 0 20T12 18", INK, 5),
};
const ARMS = {
  happy: ["M-46 4Q-62-4-66-26", "M46 4Q62-4 66-26"], talk: ["M-46 8Q-60 18-62 32", "M46 4Q64 2 68-16"],
  calm: ["M-46 8Q-58 22-54 38", "M46 8Q58 22 54 38"], shy: ["M-46 10Q-50 30-26 30", "M46 10Q50 30 26 30"], worry: ["M-46 2Q-66 2-52-20", "M46 2Q66 2 52-20"],
};
/* A character with its feet at (x, y). */
function character(who, mood = "happy", x = 0, y = 0, s = 1, flip = false) {
  const c = CAST[who], id = "k" + ++uid, wait = uid * 1.37 % 5, look = mood === "shy" ? 4 : 0, side = mood === "shy" ? -3 : 3;
  const eye = X => `<g class="eye" style="transform-origin:${X}px -8px;animation-delay:-${wait.toFixed(2)}s"><ellipse cx="${X}" cy="-8" rx="13" ry="15" fill="#fff"/>${mv("look", `<circle cx="${X + side}" cy="${-7 + look}" r="7" fill="${INK}"/><circle cx="${X + side + 2.5}" cy="${-10 + look}" r="2.2" fill="#fff"/>`, 0, 0, wait.toFixed(2))}</g>`;
  const f = flip ? -1 : 1;
  return `<g class="chr" transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="46" ry="7" fill="${INK}" opacity=".18"/>
  <g class="bob" style="animation-delay:-${wait.toFixed(2)}s"><g transform="translate(0 -72)">${line("M-15 40V68H-24M15 40V68H24")}
  <g transform="scale(${f} 1)">${mv(mood === "happy" ? "wave" : mood === "worry" ? "shiver" : "swing", line(ARMS[mood][0]), -46, 5, (wait + .3).toFixed(2))}${mv(mood === "happy" || mood === "talk" ? "wave" : mood === "worry" ? "shiver" : "swing", line(ARMS[mood][1]), 46, 5, wait.toFixed(2))}</g>
  <clipPath id="${id}"><path d="${c.d}"/></clipPath>
  <g transform="scale(${f} 1)"><path d="${c.tail}" fill="${c.dark}"/></g><path d="${c.d}" fill="${c.fill}"/>
  <g clip-path="url(#${id})"><path d="M-70 26Q0 50 70-20V80H-70Z" fill="${c.dark}" opacity=".45"/><ellipse cx="-26" cy="-34" rx="16" ry="7" fill="#fff" opacity=".35" transform="rotate(-28 -26 -34)"/></g>
  <g transform="scale(${f} 1)">${eye(-17)}${eye(17)}</g>${mood === "talk" ? mv("chat", MOUTH.talk, 0, 16) : MOUTH[mood]}
  ${mood === "worry" ? line("M-28-30L-14-26M28-30L14-26", INK, 4) + mv("drip", '<path d="M44-34q7 11 0 14q-7-3 0-14Z" fill="#9be0ff"/>') : ""}
  ${mood === "shy" ? '<circle cx="-32" cy="10" r="6" fill="#ff6a5a" opacity=".55"/><circle cx="32" cy="10" r="6" fill="#ff6a5a" opacity=".55"/>' : ""}
  </g></g></g>`;
}
const avatar = (who, mood = "happy") => `<svg viewBox="-72 -132 144 140" aria-hidden="true">${character(who, mood)}</svg>`;

const box = (x, y, w, h, f, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" rx="${r}"/>`;
const disc = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${box(-5, -40, 10, 40, "#8a4b32")}${mv("sway", disc(0, -66, 32, "#3f9d63") + disc(-22, -50, 22, "#358a55") + disc(22, -52, 22, "#4fb374"), 0, -30, x % 5)}</g>`;
const cloud = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".85">${mv("drift", '<circle r="16"/><circle cx="20" cy="-7" r="20"/><circle cx="43" r="15"/><rect x="-4" y="2" width="50" height="14" rx="7"/>', 0, 0, x % 9)}</g>`;
const PLACES = {
  street: () => box(0, 0, 400, 240, "#ffc9a3") + disc(322, 58, 26, "#fff3cf") + cloud(60, 46, .9) +
    [[0, 70, 70, "#f29a72"], [64, 44, 78, "#e87f5c"], [136, 84, 62, "#f29a72"], [262, 92, 66, "#f29a72"], [322, 66, 84, "#e87f5c"]].map(([x, y, w, f]) => box(x, y, w, 130, f) + [0, 1, 2].map(r => [0, 1].map(c => box(x + 13 + c * (w / 2 - 3), y + 16 + r * 28, 15, 17, r === c ? "#ffe9a8" : "#a94a3c", 2)).join("") + (r === 1 && x % 4 === 0 ? mv("flick", box(x + 13, y + 44, 15, 17, "#ffe9a8", 2), 0, 0, x % 7) : "")).join("")).join("") +
    box(0, 180, 400, 60, "#b9574a") + box(0, 180, 400, 7, "#ffe3cf") + [30, 130, 230, 330].map(x => box(x, 220, 48, 5, "#ffd9c2", 2)).join(""),
  park: () => box(0, 0, 400, 240, "#a9e0ff") + disc(66, 52, 24, "#fff3b8") + cloud(250, 44, 1) + `<path d="M0 150Q90 96 200 142T400 122V240H0Z" fill="#8fd19a"/><path d="M0 178Q150 146 400 176V240H0Z" fill="#5fb97b"/>` + tree(48, 176, 1) + tree(356, 172, 1.2) +
    [[110, 218], [292, 212], [196, 228], [24, 222]].map(([x, y]) => disc(x, y, 4, "#fff") + disc(x, y, 1.7, "#ffb400")).join("") + `<g transform="translate(120 150)">${mv("flutter", mv("flap", '<ellipse cx="-5" rx="6" ry="8" fill="#ff4f8b"/><ellipse cx="5" rx="6" ry="8" fill="#ff9dc0"/>') + box(-1, -7, 2, 14, INK, 1))}</g>`,
  cafe: () => box(0, 0, 400, 240, "#ffd9b0") + box(0, 176, 400, 64, "#b8623f") + box(34, 34, 116, 90, "#fff", 6) + box(41, 41, 102, 76, "#9ed8f0", 3) + box(89, 41, 6, 76, "#fff") +
    box(244, 38, 126, 74, "#3b2430", 6) + [54, 68, 82, 96].map((y, i) => box(258, y, [74, 58, 82, 48][i], 5, "#ffd9b0", 2)).join("") +
    [200].map(x => mv("lampsway", box(x - 1.5, 0, 3, 34, "#3b2430") + `<path d="M${x - 24} 56Q${x} 14 ${x + 24} 56Z" fill="#e2503a"/>` + disc(x, 58, 7, "#fff2b0"), x, 0)).join("") + box(0, 170, 400, 8, "#8f4630"),
  office: () => box(0, 0, 400, 240, "#c6dcf5") + box(0, 178, 400, 62, "#5f7fae") + [22, 144, 266].map(x => box(x, 28, 112, 88, "#eaf5ff", 4) + `<path d="M${x} 116V84l24-14 22 18 30-30 36 26v32Z" fill="#9fc3ea"/>` + box(x + 54, 28, 4, 88, "#7f9fca")).join("") +
    `<g transform="translate(372 178)">${box(-13, -26, 26, 26, "#e2503a", 4)}${mv("sway", '<path d="M0-26Q-30-50-20-80Q0-60 0-26Q4-66 24-74Q26-44 0-26" fill="#3f9d63"/>', 0, -26)}</g>`,
  party: () => box(0, 0, 400, 240, "#f7a8c9") + box(0, 178, 400, 62, "#a83c72") + `<path d="M-5 26Q100 70 200 34T405 30" fill="none" stroke="${INK}" stroke-width="2.5"/>` +
    [[26, 38, "#ffd23f"], [74, 50, "#2f5bff"], [124, 51, "#fff"], [174, 42, "#e2503a"], [232, 32, "#8a5cf6"], [290, 34, "#ffd23f"], [346, 38, "#2f5bff"]].map(([x, y, f]) => mv("flag", `<path d="M${x - 11} ${y}h22l-11 24Z" fill="${f}"/>`, x, y, x % 3)).join("") +
    [[30, 118, "#2f5bff"], [372, 110, "#ffd23f"], [346, 130, "#fff"]].map(([x, y, f]) => mv("float", `<path d="M${x} ${y + 21}q6 22-3 40" stroke="${INK}" stroke-width="1.8" fill="none"/><ellipse cx="${x}" cy="${y}" rx="17" ry="21" fill="${f}"/>`, x, y + 60, x % 4)).join(""),
  home: () => box(0, 0, 400, 240, "#bfe5d8") + box(0, 180, 400, 60, "#c98052") + box(28, 40, 74, 58, "#fff", 4) + `<path d="M34 92l20-26 14 16 10-10 18 20Z" fill="#ff8a65"/>` + disc(84, 56, 6, "#ffd23f") +
    box(124, 118, 160, 56, "#e2503a", 16) + box(110, 138, 30, 48, "#c43c29", 12) + box(268, 138, 30, 48, "#c43c29", 12) + box(138, 156, 132, 24, "#f0705b", 8) +
    box(345, 82, 5, 100, INK) + mv("glow", '<circle cx="348" cy="76" r="44" fill="#fff3b8"/>', 348, 76) + `<path d="M322 86h52l-12-36h-28Z" fill="#ffe08a"/>` + box(328, 180, 40, 5, INK, 2),
  stage: () => box(0, 0, 400, 240, "#46204a") + mv("beam", '<path d="M200-20L70 200H330Z" fill="#ffe9a8" opacity=".28"/>', 200, -20) + box(0, 184, 400, 56, "#c47a45") + box(0, 184, 400, 6, "#e6a066") + `<ellipse cx="200" cy="208" rx="116" ry="15" fill="#ffe9a8" opacity=".5"/>` +
    `<path d="M0 0H66Q70 110 28 190H0Z" fill="#d23b45"/><path d="M400 0H334Q330 110 372 190H400Z" fill="#d23b45"/><path d="M22 0Q32 100 10 190M44 0Q50 100 20 190M378 0Q368 100 390 190M356 0Q350 100 380 190" stroke="#a3262f" stroke-width="5" fill="none"/>`,
};
/* A place with one to three characters, and an optional line of speech above the one who talks. */
function scene(place, cast, moods, say) {
  const xs = { 1: [200], 2: [122, 278], 3: [76, 200, 324] }[cast.length], s = [1.2, 1.08, .88][cast.length - 1];
  let t = moods.indexOf("talk"); if (t < 0) t = 0;
  let bubble = "";
  if (say) {
    const words = say.split(" "), rows = [""];
    for (const w of words) (rows[rows.length - 1] + " " + w).length > 23 ? rows.push(w) : rows[rows.length - 1] = (rows[rows.length - 1] + " " + w).trim();
    const w = Math.max(...rows.map(r => r.length)) * 8.4 + 26, h = rows.length * 18 + 14, x = Math.min(Math.max(xs[t], w / 2 + 8), 392 - w / 2), y = 8;
    bubble = `<path d="M${xs[t] - 8} ${y + h - 2}h16l-6 13Z" fill="#fff"/>${box(x - w / 2, y, w, h, "#fff", 14)}` + rows.map((r, i) => `<text x="${x}" y="${y + 21 + i * 18}" text-anchor="middle" font-size="15" font-weight="600" fill="${INK}">${esc(r)}</text>`).join("");
  }
  return `<svg class="scene" viewBox="0 0 400 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${PLACES[place]()}${cast.map((w, i) => character(w, moods[i], xs[i], 216, s, i > 0 && i === cast.length - 1)).join("")}${bubble}</svg>`;
}
const I = {
  today: '<path d="M12 2.5v3M12 18.500v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="4.5"/>',
  learn: '<path d="M12 6.500C9.5 4.5 6.5 4 3 4.500v14c3.5-.5 6.5 0 9 2 2.5-2 5.5-2.5 9-2v-14c-3.5-.5-6.5 0-9 2Zm0 0v14"/>',
  practice: '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500V22"/>',
  town: '<path d="M3 21V10l6-4v15M9 21V3l12 5v13M2 21h20M14 12h2M14 16h2"/>',
  you: '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21c1-5 4.5-7 8.5-7s7.5 2 8.5 7"/>',
  x: '<path d="M5 5l14 14M19 5L5 19"/>', back: '<path d="M15 4l-8 8 8 8"/>', next: '<path d="M9 4l8 8-8 8"/>', check: '<path d="M4 12.500l5.5 5.500L20 6.5"/>', gear: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.7"/><circle cx="8" cy="17" r="2.7"/>',
};
const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;
