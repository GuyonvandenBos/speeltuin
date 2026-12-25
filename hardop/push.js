/* Meldingen. The server (server/worker.js) only gets: the push address of this device, the time, time zone, language and the last day you practised. */
const PUSH_URL = "https://hardop-push.guyonvdbos.workers.dev/sub", PUSH_KEY = "BHtmOVsOTXDeVuJvsUCAPBswNEQdv4fymR6SL98rMzUAeAEscJB-_HLtUd72sot5hI0NpYzMccFQSJxyOspaMc0", PUSH_SAVED = "hardop-push-v1";
/* Kept apart from the backup, because it belongs to this device. Holds the chosen time, or nothing when off. */
const pushTime = () => { try { const t = localStorage.getItem(PUSH_SAVED); return /^\d\d:\d\d$/.test(t) ? t : null; } catch { return null; } };
const canPush = () => "PushManager" in window && "Notification" in window && "serviceWorker" in navigator && location.protocol.startsWith("http");
const pushCall = (method, body) => fetch(PUSH_URL, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).then(r => { if (!r.ok) throw Error("push " + r.status); });
async function pushSend(time, hello) {
  const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
  const sub = old || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(PUSH_KEY.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)) }), { endpoint, keys } = sub.toJSON();
  try { await pushCall("PUT", { endpoint, p256dh: keys.p256dh, auth: keys.auth, time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: LANG, done: didToday() ? ymd() : "", hello }); }
  catch (e) { if (!old) sub.unsubscribe().catch(() => {}); throw e; }
}
/* After every exercise and when the app opens. Silent, because practising must never depend on it. */
function pushSync() { const t = pushTime(); if (t && canPush() && Notification.permission === "granted") pushSend(t).catch(() => {}); }
async function pushOff() {
  try { localStorage.removeItem(PUSH_SAVED); } catch {}
  if (!canPush()) return;
  const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (!sub) return;
  await Promise.allSettled([pushCall("DELETE", { endpoint: sub.endpoint }), sub.unsubscribe()]); // without the address here, the server forgets it at the next message
}
function pushBox() {
  const t = pushTime(), iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), home = matchMedia("(display-mode:standalone)").matches || navigator.standalone === true;
  const off = !canPush() || (iphone && !home), no = !off && Notification.permission === "denied", on = !off && !no && t;
  return `<h3>${L("Messages from Hardop", "Berichten van Hardop")}</h3><p>${off ? iphone ? L("On an iPhone this works once Hardop is on your home screen. Tap Share, then Add to Home Screen, and open it from there. You need iOS 16.4 or newer.", "Op een iPhone werkt dit als Hardop op je beginscherm staat. Tik op Deel, dan op Zet op beginscherm, en open hem daar. Je hebt iOS 16.4 of nieuwer nodig.") : L("This browser can't receive messages. The calendar reminder below does work.", "Deze browser kan geen berichten ontvangen. De herinnering in je agenda hieronder werkt wel.")
    : no ? L("Notifications for Hardop are blocked. Allow them in the settings of your phone or browser, then come back here.", "Meldingen voor Hardop zijn geblokkeerd. Sta ze toe bij de instellingen van je telefoon of browser en kom dan hier terug.")
    : on ? L("They're on. You get at most one a day, and none when you've already practised.", "Ze staan aan. Je krijgt er hoogstens één per dag, en geen als je al hebt geoefend.") : L("One message on days you haven't practised yet, at a time you choose.", "Eén bericht op dagen dat je nog niet hebt geoefend, op een tijd die jij kiest.")}</p>
  ${off || no ? "" : `<label class="field">${L("Time of the message", "Tijd van het bericht")}<input type="time" id="ptime" value="${t || "17:00"}"></label>${btn(on ? L("Save time", "Bewaar tijd") : L("Turn on messages", "Zet berichten aan"), "pushon", "", "alt")}${on ? btn(L("Turn off messages", "Zet berichten uit"), "pushoff", "", "alt") : ""}<p class="mute">${L("For this, a small server knows the address of this device, the time, your time zone, your language and the last day you practised. Your name, diary, fears and scores stay here. Turning it off erases it.", "Hiervoor kent een kleine server het adres van dit toestel, de tijd, je tijdzone, je taal en de laatste dag dat je oefende. Je naam, dagboek, angsten en cijfers blijven hier. Zet je het uit, dan wordt dat gewist.")}</p>`}`;
}
const pushDraw = () => { if ($("pushbox")) $("pushbox").innerHTML = pushBox(); };
async function pushOn(el) {
  const time = $("ptime").value, first = !pushTime(); if (!/^\d\d:\d\d$/.test(time)) return toast(L("Pick a time first.", "Kies eerst een tijd."));
  el.disabled = true;
  try {
    if (await Notification.requestPermission() !== "granted") { pushDraw(); return toast(L("Without your permission I can't send anything.", "Zonder je toestemming kan ik niets sturen.")); }
    await pushSend(time, first); localStorage.setItem(PUSH_SAVED, time); pushDraw(); toast(first ? L("Done. A first message is on its way.", "Gelukt. Het eerste bericht is onderweg.") : L("Time saved", "Tijd bewaard"));
  } catch { pushDraw(); toast(L("That didn't work. Check your internet and try again.", "Dat lukte niet. Kijk of je internet hebt en probeer het nog eens.")); }
}
