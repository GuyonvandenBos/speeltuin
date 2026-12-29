// The page: microphone in, notes.js does the measuring, a small text file comes out.
'use strict';

const MAX_SECONDS = 15 * 60;

const $ = id => document.getElementById(id);
const canvas = $('picture'), paint = canvas.getContext('2d');
let notes = null, stopSound = null, timer = 0, awake = null, text = '', drawn = 0;

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const show = name => { document.body.dataset.state = name; };
const say = message => { $('status').textContent = message; };

function colour(v) {  // dark blue → violet → orange → cream
  const stops = [[13, 16, 33], [58, 32, 104], [178, 58, 98], [247, 145, 72], [255, 240, 200]];
  const x = Math.max(0, Math.min(0.999, v)) * 4, i = Math.floor(x), t = x - i;
  return stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * t));
}

function drawRow(row) {
  const { width: w, height: h } = canvas, step = 3;
  paint.drawImage(canvas, -step, 0);
  const image = paint.createImageData(step, h), loud = Math.max(...row.subarray(0, BANDS));
  drawn = Math.max(drawn * 0.995, loud, 90);
  for (let y = 0; y < h; y++) {
    const [r, g, b] = colour((row[Math.floor((1 - (y + 0.5) / h) * BANDS)] - drawn + 130) / 130);
    for (let x = 0; x < step; x++) image.data.set([r, g, b, 255], (y * step + x) * 4);
  }
  paint.putImageData(image, w - step, 0);
}

async function openMicrophone(onBlock) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
    constructor() { super(); this.block = new Float32Array(2048); this.n = 0; }
    process([input]) {
      if (input.length) for (let i = 0; i < input[0].length; i++) {
        let v = 0; for (const channel of input) v += channel[i];
        this.block[this.n++] = v / input.length;
        if (this.n === 2048) { this.port.postMessage(this.block.slice()); this.n = 0; }
      }
      return true;
    }
  });`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    await context.audioWorklet.addModule(url);
    await context.resume();
  } catch (problem) { stream.getTracks().forEach(t => t.stop()); context.close(); throw problem; }
  URL.revokeObjectURL(url);
  const tap = new AudioWorkletNode(context, 'tap', { numberOfOutputs: 1 });
  tap.port.onmessage = e => onBlock(e.data);
  context.createMediaStreamSource(stream).connect(tap);
  tap.connect(context.destination);  // silent, but some browsers only run what is connected
  const stop = () => { tap.port.onmessage = null; stream.getTracks().forEach(t => t.stop()); context.close(); };
  stream.getTracks()[0].addEventListener('ended', () => finish('The microphone was taken away, so I stopped here.'));
  return { rate: context.sampleRate, stop };
}

async function start() {
  if (!navigator.mediaDevices?.getUserMedia) return say('This browser can’t use the microphone here. Try Safari or Chrome.');
  $('go').disabled = true; say('Asking for the microphone…');
  const early = [];
  try {
    const mic = await openMicrophone(block => {
      if (!notes) return early.push(block);
      const rows = notes.rows.length;
      notes.add(block);
      if (notes.rows.length > rows) drawRow(notes.lastRow);
    });
    notes = new Notes(mic.rate); stopSound = mic.stop; early.forEach(b => notes.add(b));
  } catch (problem) {
    $('go').disabled = false;
    return say(problem.name === 'NotAllowedError' ? 'I need the microphone for this. Allow it in your browser and try again.'
      : `The microphone didn’t start (${problem.message}).`);
  }
  $('go').disabled = false;
  paint.fillStyle = 'rgb(13,16,33)'; paint.fillRect(0, 0, canvas.width, canvas.height); drawn = 0;
  show('listening'); tick(); timer = setInterval(tick, 500); stayAwake();
}

async function stayAwake() { try { awake = await navigator.wakeLock?.request('screen'); } catch { awake = null; } }

function tick() {
  $('time').textContent = clock(notes.seconds);
  const level = notes.lastRow ? notes.lastRow[BANDS + 13] / 2.4 - 100 : -100;
  say(level < -62 ? 'I hear almost nothing. Start the song, or turn it up.' : level < -48 ? 'I hear it, but softly. A bit louder is better.'
    : level > -4 ? 'Very loud. Turn it down a little.' : 'I hear it well.');
  if (notes.seconds > MAX_SECONDS) finish('That’s 15 minutes, so I stopped here.');
}

async function finish(message) {
  if (!stopSound) return;
  stopSound(); stopSound = null; clearInterval(timer); awake?.release().catch(() => {}); awake = null;
  if (notes.seconds < 10) { notes = null; show('ready'); return say('That was under 10 seconds, too short to say much. Try again.'); }
  show('done'); say(message || `Done: ${clock(notes.seconds)} of listening. Now send it to Claude.`);
}

async function makeFile() {
  const song = $('song').value.trim();
  text = await notes.file(song);
  const name = `listen-along${song ? '-' + song.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) : ''}.txt`;
  return new File([text], name, { type: 'text/plain' });
}

async function save() {
  const file = await makeFile(), link = document.createElement('a');
  link.href = URL.createObjectURL(file); link.download = file.name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  say(`Saved as ${file.name}. Attach it in your chat with Claude.`);
}

async function share() {
  const file = await makeFile();
  if (!navigator.canShare?.({ files: [file] })) return save();
  try { await navigator.share({ files: [file] }); say('Sent. You can close this page.'); }
  catch (problem) { if (problem.name !== 'AbortError') save(); }
}

$('go').onclick = start;
$('stop').onclick = () => finish();
$('share').onclick = share;
$('save').onclick = save;
$('again').onclick = () => { notes = null; show('ready'); say(''); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && stopSound) stayAwake(); });
