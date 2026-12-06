// End-to-end test van de app in Chromium (telefoonformaat) tegen `npm run dev`.
// Gebruik: BASE=http://127.0.0.1:8788 node tools/test-app.js   (SHOTS=map voor screenshots)
import { chromium, devices } from 'playwright';
import assert from 'node:assert/strict';

const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const SHOTS = process.env.SHOTS;
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['Pixel 7'], locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); };
const ok = (m) => console.log('ok ', m);
const state = async () => { await page.waitForTimeout(350); return page.evaluate(() => JSON.parse(localStorage.getItem('ijzer.v1'))); };

await page.goto(BASE + '/');
await page.waitForSelector('.hero');
assert.match(await page.textContent('.greet'), /Goe/);
// Nieuw toestel: het eigen programma staat er meteen in, gekoppeld aan zo/ma/di/do.
let s0 = await page.evaluate(async () => { const { state } = await import('/js/store.js'); return JSON.parse(JSON.stringify(state)); });
assert.deepEqual(s0.routines.map((r) => r.name), ['Full body A', 'Benen', 'Rug en armen', 'Full body B']);
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((d) => s0.schedule.days[d].on), [true, true, true, false, true, false, false]);
assert.equal(s0.routines[0].items[0].exId, 'leg-press', 'goblet squat vervangen door leg press');
assert.ok(!JSON.stringify(s0.routines).includes('goblet'), 'nergens meer goblet squats');
assert.equal(s0.routines[0].items[4].reps, 30, 'plank 30 seconden');
assert.deepEqual([0, 1, 2, 4].map((d) => s0.schedule.days[d].time), ['22:00', '22:00', '22:00', '22:00'], 'trainingen om 22:00');
ok('eigen programma geladen op nieuw toestel');

// Bestaand toestel met de oude voorbeeldschema's: eenmalig omgezet.
await page.evaluate(async () => {
  const { wipe } = await import('/js/store.js');
  wipe(); // voorkomt dat de pagina bij het sluiten de oude data terugschrijft
  const old = { v: 1, workouts: [], routines: [{ id: 'a', name: 'Push', items: [] }, { id: 'b', name: 'Pull', items: [] }, { id: 'c', name: 'Benen', items: [] }, { id: 'd', name: 'Mijn eigen', items: [] }],
    schedule: { days: { 3: { on: true, time: '07:00', routineId: 'd' }, 1: { on: false, time: '19:30', routineId: 'a' } }, remindOn: true, remindAt: '08:00', preOn: true, preMin: 60 } };
  localStorage.setItem('ijzer.v1', JSON.stringify(old));
});
await page.goto('about:blank'); await page.goto(BASE + '/');
await page.waitForSelector('.hero');
s0 = await page.evaluate(async () => { const { state } = await import('/js/store.js'); return JSON.parse(JSON.stringify(state)); });
assert.deepEqual(s0.routines.map((r) => r.name), ['Mijn eigen', 'Full body A', 'Benen', 'Rug en armen', 'Full body B']);
assert.equal(s0.schedule.days[1].time, '19:30', 'eigen tijd blijft');
assert.equal(s0.schedule.days[3].routineId, 'd', 'eigen dag blijft');
assert.equal(s0.routines.find((r) => r.id === s0.schedule.days[1].routineId).name, 'Benen');
ok('bestaand toestel: oude voorbeeldschema\'s vervangen, eigen instellingen blijven');
// Toestel met programma versie 1 (18:00): naar 19:00, zelf gekozen tijden blijven.
await page.evaluate(async () => {
  const { wipe, state } = await import('/js/store.js');
  const v1 = JSON.parse(JSON.stringify(state));
  v1.program = 1; v1.schedule.days[0].time = '18:00'; v1.schedule.days[1].time = '19:00'; v1.schedule.days[2].time = '18:00'; v1.schedule.days[4].time = '20:15';
  wipe(); localStorage.setItem('ijzer.v1', JSON.stringify(v1));
});
await page.goto('about:blank'); await page.goto(BASE + '/'); await page.waitForSelector('.hero');
s0 = await page.evaluate(async () => { const { state } = await import('/js/store.js'); return JSON.parse(JSON.stringify(state)); });
assert.deepEqual([0, 1, 2, 4].map((d) => s0.schedule.days[d].time), ['22:00', '22:00', '22:00', '20:15']);
assert.equal(s0.program, 3);
ok('bestaand programma: 18:00 en 19:00 worden 22:00, eigen tijden blijven');
await page.evaluate(async () => { const { wipe } = await import('/js/store.js'); wipe(); });
await page.goto('about:blank'); await page.goto(BASE + '/'); await page.waitForSelector('.hero');
await shot('01-vandaag');
ok('Vandaag laadt');

// Planning: vandaag als trainingsdag met schema Push.
await page.click('.tabs a[data-tab="planning"]');
const dow = await page.evaluate(() => new Date().getDay());
if (!(await page.isChecked(`[data-in="dayOn"][data-d="${dow}"]`))) await page.check(`[data-in="dayOn"][data-d="${dow}"]`, { force: true });
await page.selectOption(`[data-in="dayRoutine"][data-d="${dow}"]`, { label: 'Full body A' });
await page.fill(`[data-in="dayTime"][data-d="${dow}"]`, '23:30');
await page.dispatchEvent(`[data-in="dayTime"][data-d="${dow}"]`, 'change');
let s = await state();
assert.equal(s.schedule.days[dow].on, true);
assert.equal(s.schedule.days[dow].time, '23:30');
assert.ok(s.schedule.days[dow].routineId);
await shot('02-planning');
ok('planning opgeslagen');

// Vandaag toont trainingsdag met motivatiebericht dat niet verandert bij herladen.
await page.click('.tabs a[data-tab="vandaag"]');
await page.waitForSelector('#motd');
const m1 = await page.textContent('#motd');
await page.reload(); await page.waitForSelector('#motd');
assert.equal(await page.textContent('#motd'), m1, 'bericht van de dag blijft hetzelfde');
await page.click('[data-a="newMotd"]');
assert.notEqual(await page.textContent('#motd'), m1, 'ander bericht na shuffle');
await shot('03-trainingsdag');
ok('motivatiebericht van de dag + shuffle');

// Training starten vanuit de hero.
await page.click('.hero [data-a="startRoutine"]');
await page.waitForSelector('.exblock');
assert.equal(await page.locator('.exblock').count(), 5);
assert.equal(await page.locator('.exblock').first().locator('.setrow').count(), 3);
assert.match(await page.locator('.exblock').nth(2).textContent(), /Licht, of incline push-ups/, 'notitie uit schema');
// Eerste set: 60 kg x 8
const first = page.locator('.exblock').first();
await first.locator('[data-f="w"]').first().fill('60');
await first.locator('[data-f="r"]').first().fill('8');
await first.locator('[data-a="toggleSet"]').first().click();
await page.waitForSelector('#rest:not([hidden])');
ok('rusttimer start na afvinken');
await page.click('#restPlus');
await page.click('#restSkip');
assert.ok(await page.locator('#rest').isHidden());
// Tweede set: lege velden nemen suggestie (60 x 8) over.
await first.locator('[data-a="toggleSet"]').nth(1).click();
s = await state();
assert.deepEqual([s.active.items[0].sets[1].w, s.active.items[0].sets[1].r], [60, 8]);
ok('suggestie wordt overgenomen bij afvinken');
await page.click('#restSkip');
// Opwarmset via setmenu op set 3.
await first.locator('[data-a="setMenu"]').nth(2).click();
await page.click('#smWarm');
await page.waitForTimeout(250);
assert.equal((await state()).active.items[0].sets[2].warm, true);
// Oefening toevoegen via kiezer met zoeken.
await page.click('[data-a="addItem"]');
await page.fill('#pickQ', 'plank');
await page.click('[data-pick="plank"]');
await page.click('#pickDone');
await page.waitForTimeout(300);
const plank = page.locator('.exblock').last();
assert.match(await plank.textContent(), /Plank/);
await plank.locator('[data-f="t"]').first().fill('75');
await plank.locator('[data-a="toggleSet"]').first().click();
await page.click('#restSkip');
await page.fill('[data-in="wnotes"]', 'Goeie sessie');
// Herladen tijdens training: niets kwijt.
await page.reload(); await page.waitForSelector('.exblock');
assert.equal(await page.locator('.setrow.done').count(), 3);
await shot('04-training'); if (SHOTS) await page.screenshot({ path: `${SHOTS}/04b-training-viewport.png` });
ok('training overleeft herladen');

// Schijvencalculator.
await first.locator('[data-a="itemMenu"]').click();
await page.fill('#plW', '100');
assert.match(await page.textContent('#plOut'), /25.*15/);
await page.click('.sheet-bg', { position: { x: 10, y: 10 } });
await page.waitForTimeout(300);
ok('schijvencalculator (100 kg = 25 + 15 per kant)');

await page.click('[data-a="finish"]');
await page.waitForURL(/#\/klaar\//);
await shot('05-klaar');
s = await state();
assert.equal(s.workouts.length, 1);
assert.equal(s.active, null);
const w = s.workouts[0];
assert.equal(w.items.length, 2, 'alleen oefeningen met afgevinkte sets');
assert.equal(w.notes, 'Goeie sessie');
ok('afronden slaat training op');
// Gebruikt gewicht wordt in het schema onthouden en overal naast de reps getoond.
const fbA = s.routines.find((r) => r.name === 'Full body A');
assert.equal(fbA.items.find((i) => i.exId === 'leg-press').w, 60, 'schema onthoudt 60 kg');
await page.goto(BASE + '/#/schemas');
assert.match(await page.textContent('.view'), /Leg press\s*3×10 · 60 kg/);
await page.goto(BASE + '/#/oefeningen');
await page.fill('.search', 'leg press');
assert.match(await page.textContent('#exList'), /laatst 60 kg × 8/);
// Gewicht in het schema zelf aanpassen voor een oefening die je nog niet gedaan hebt.
await page.goto(BASE + `/#/schema/${fbA.id}`);
await page.fill('[data-in="rW"][data-i="1"]', '45');
assert.match(await page.textContent('.view'), /Laatst: 60 kg × 8/);
await page.waitForTimeout(350);
await page.evaluate(async () => { const { state } = await import('/js/store.js'); return state; });
assert.equal((await state()).routines.find((r) => r.name === 'Full body A').items[1].w, 45);
ok('gebruikt gewicht onthouden in schema, zichtbaar bij schema\'s en oefeningen');

// Tweede (oudere) training invoegen om records te testen: zet de eerste een week terug.
await page.evaluate(async () => {
  const { state, save } = await import('/js/store.js');
  for (const w of state.workouts) { w.start -= 7 * 864e5; w.end -= 7 * 864e5; }
  save(true);
});
await page.goto(BASE + '/#/training');
await page.click('[data-a="startEmpty"]');
await page.click('[data-a="addItem"]');
await page.fill('#pickQ', 'leg press');
await page.click('[data-pick="leg-press"]');
await page.click('#pickDone');
await page.waitForTimeout(300);
const b = page.locator('.exblock').first();
assert.match(await b.locator('.prev').first().textContent(), /60 kg × 8/, 'vorige keer zichtbaar');
await b.locator('[data-f="w"]').first().fill('65');
await b.locator('[data-f="r"]').first().fill('8');
await b.locator('[data-a="toggleSet"]').first().click();
assert.equal(await b.locator('.setrow.done .tick svg path').first().getAttribute('d'), 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3', 'trofee bij record');
await page.click('#restSkip');
await page.click('[data-a="finish"]');
await page.waitForURL(/#\/klaar\//);
assert.match(await page.textContent('.prlist'), /Zwaarste gewicht.*65 kg/s);
ok('nieuw record herkend (65 kg > 60 kg)');

// Historie, detail, bewerken.
await page.click('.tabs a[data-tab="historie"]');
await page.waitForSelector('.cal');
assert.equal(await page.locator('.wcard').count(), 2);
await shot('06-historie');
await page.locator('.wcard').first().click();
await page.waitForSelector('table.sets');
await page.click('a[href$="/bewerk"]');
await page.fill('[data-in="wname"]', 'Bankdag');
await page.click('[data-a="saveEdit"]');
await page.waitForSelector('table.sets');
assert.equal(await page.textContent('#title'), 'Bankdag');
ok('historie, detail en bewerken');

// Oefeningdetail met grafiek en tooltip.
await page.goto(BASE + '/#/oefening/leg-press');
await page.waitForSelector('.chart svg path.line');
const box = await page.locator('.chart svg').boundingBox();
await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
assert.ok(await page.locator('.chart .tip').isVisible());
assert.match(await page.textContent('.statgrid'), /65 kg/);
await shot('07-oefening');
ok('oefeningdetail: records en grafiek met tooltip');

// Eigen oefening.
await page.goto(BASE + '/#/oefeningen');
await page.click('[data-a="newExercise"]');
await page.fill('#exName', 'Sled push');
await page.selectOption('#exGroup', 'Benen');
await page.click('#exSave');
await page.waitForURL(/#\/oefening\/sled-push/);
ok('eigen oefening aanmaken');

// Schema bewerken.
await page.goto(BASE + '/#/schemas');
await page.click('[data-a="newRoutine"]');
await page.fill('[data-in="rName"]', 'Full body');
await page.click('[data-a="rAdd"]');
await page.click('[data-pick="deadlift"]');
await page.click('[data-pick="pull-ups"]');
await page.click('#pickDone');
await page.waitForTimeout(300);
s = await state();
assert.equal(s.routines.at(-1).name, 'Full body');
assert.equal(s.routines.at(-1).items.length, 2);
ok("schema's maken");

// Instellingen + export.
await page.goto(BASE + '/#/instellingen');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="exportJson"]')]);
const json = JSON.parse(await (await import('node:fs')).promises.readFile(await dl.path(), 'utf8'));
assert.equal(json.workouts.length, 2);
assert.equal(json.sync.device, undefined, 'apparaatsleutel niet in export');
const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="exportCsv"]')]);
assert.match(await (await import('node:fs')).promises.readFile(await dl2.path(), 'utf8'), /Leg press;Benen;1;nee;65;8/);
await shot('08-instellingen');
ok('export JSON en CSV');

// Reservekopie maken en terugzetten in een schone context.
await page.click('[data-a="backupNow"]');
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ijzer.v1')).sync.lastBackup);
const code = (await state()).sync.secret;
const ctx2 = await browser.newContext({ ...devices['Pixel 7'], locale: 'nl-NL' });
const p2 = await ctx2.newPage();
await p2.goto(BASE + '/#/instellingen');
await p2.click('[data-a="restore"]');
await p2.fill('#rsCode', code);
await p2.click('#rsGo');
await p2.waitForURL(/#\/$/);
const s2 = await p2.evaluate(() => JSON.parse(localStorage.getItem('ijzer.v1')));
assert.equal(s2.workouts.length, 2);
assert.equal(s2.sync.secret, code, 'sync-code overgenomen');
await ctx2.close();
ok('reservekopie maken en terugzetten op ander toestel');

// Offline: service worker levert de app zonder netwerk.
await page.goto(BASE + '/');
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await ctx.setOffline(true);
await page.reload();
await page.waitForSelector('.weekstrip');
await ctx.setOffline(false);
ok('werkt offline');

// Alles wissen.
await page.goto(BASE + '/#/instellingen');
await page.click('[data-a="wipe"]');
await page.click('#sheetOk');
await page.waitForURL(BASE + '/');
await page.waitForSelector('.hero');
assert.equal(((await state()) || { workouts: [] }).workouts.length, 0);
ok('alle data wissen');

const relevant = errors.filter((e) => !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(e));
assert.deepEqual(relevant, [], 'geen fouten in de console');
ok('geen consolefouten');
await browser.close();
