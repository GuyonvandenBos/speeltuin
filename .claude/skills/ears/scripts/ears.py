"""The listening itself. Started by listen.py, which sets up what this needs."""
import argparse
import base64
import gzip
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import librosa
import numpy as np
from scipy.signal import butter, find_peaks, sosfiltfilt

SR = 22050
CLAP_SR = 48000
PULSE_LEAD = 1.4  # how far one tempo must beat all others before it is believed
NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]

# What the sound model may choose from: prompt template, then the options.
CHOICES = {
    'genre': ('This is a {} track.', [
        'melodic house', 'deep house', 'techno', 'trance', 'drum and bass', 'dubstep', 'chillstep', 'ambient',
        'lo-fi hip hop', 'hip hop', 'trap', 'r&b', 'soul', 'funk', 'disco', 'synthwave', 'synth pop', 'indie pop',
        'pop', 'indie rock', 'rock', 'punk', 'metal', 'folk', 'country', 'jazz', 'blues', 'reggae', 'latin',
        'afrobeat', 'classical orchestral', 'solo piano', 'film score', 'choral', 'gospel', 'hardstyle']),
    'sounds': ('The sound of {}.', [
        'a piano', 'an electric piano', 'an organ', 'warm synth pads', 'a synth lead', 'plucked synths',
        'arpeggiated synths', 'a deep synth bass', 'a bass guitar', 'an acoustic guitar', 'an electric guitar',
        'a distorted guitar', 'violins and strings', 'a cello', 'a trumpet', 'a saxophone', 'a flute', 'a clarinet',
        'a harp', 'a choir', 'a kick drum', 'an acoustic drum kit', 'a drum machine', 'hi-hats', 'hand claps',
        'shakers', 'hand percussion', 'bells', 'a celesta or music box', 'a vibraphone', 'vinyl crackle', 'rain', 'birds', 'crowd noise']),
    'voice': ('{}.', [
        'instrumental music without any voice', 'a man singing', 'a woman singing', 'a man speaking',
        'a woman speaking', 'a young child speaking', 'a young child singing', 'a choir singing', 'a man rapping',
        'a woman rapping', 'chopped and pitched vocal samples']),
    'mood': ('This music feels {}.', [
        'happy', 'sad', 'melancholic', 'nostalgic', 'dreamy', 'calm', 'tender', 'hopeful', 'euphoric', 'energetic',
        'aggressive', 'dark', 'tense', 'epic', 'playful', 'romantic', 'lonely', 'triumphant']),
}


def clock(t):
    return f'{int(t) // 60}:{int(t) % 60:02d}'


def db(x):
    return 20 * np.log10(np.maximum(x, 1e-9))


# ---------- getting the sound ----------

class Trail(urllib.request.HTTPRedirectHandler):
    """Remembers every address on the way: Instagram may end at its login page."""

    def __init__(self):
        self.seen = []

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        self.seen.append(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def follow_share(link):
    trail = Trail()
    request = urllib.request.Request(link, headers={'User-Agent': 'Mozilla/5.0'})
    try:
        urllib.request.build_opener(trail).open(request, timeout=30).close()
    except OSError:
        pass  # the trail may still hold the answer
    for url in trail.seen:
        post = re.search(r'/(?:reel|p|tv)/([\w-]+)', urllib.parse.unquote(url))
        if post:
            return f'https://www.instagram.com/reel/{post[1]}/'
    raise SystemExit('[ears] Instagram did not say which reel that share link is. Open it and copy the /reel/ link.')


def read_url(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'ears/1.0'})
    for wait in (4, 12, None):  # Apple limits how often you may search
        try:
            with urllib.request.urlopen(request, timeout=30) as reply:
                return reply.read()
        except OSError as problem:
            if wait is None:
                site = urllib.parse.urlsplit(url).hostname
                raise SystemExit(f'[ears] {site} did not answer: {problem}. Try again in a few minutes.') from None
            time.sleep(wait)


def plain(text):
    return re.sub(r'[\W_]+', ' ', text.casefold()).strip()


def spotify_song(page):
    """Title, artist and length from the public page of a Spotify track."""
    tags = dict(re.findall(r'<meta (?:name|property)="([^"]+)" content="([^"]*)"', page))
    try:
        return {'title': html.unescape(tags['og:title']), 'artist': html.unescape(tags['music:musician_description']),
                'seconds': int(tags['music:duration'])}
    except (KeyError, ValueError):
        raise SystemExit('[ears] Could not read the title and artist from that Spotify page.') from None


def pick_preview(song, results):
    """The same recording: same artist, same title, same length. Rather nothing than another version."""
    for r in results:
        title, wanted = plain(r.get('trackName', '')), plain(song['title'])
        if (r.get('previewUrl') and (title.startswith(wanted) or wanted.startswith(title or '?'))
                and set(plain(song['artist'].split(',')[0]).split()) <= set(plain(r.get('artistName', '')).split())
                and abs(r.get('trackTimeMillis', 0) / 1000 - song['seconds']) <= 2):
            return r['previewUrl']
    return None


def fetch_spotify(link, folder):
    """Spotify gives no sound, but Apple publishes an open 30-second preview of most songs."""
    track = re.search(r'track[/:](\w+)', link)
    if not track:
        raise SystemExit('[ears] From Spotify I can only use links to one song, not a playlist, album or podcast.')
    song = spotify_song(read_url(f'https://open.spotify.com/track/{track[1]}').decode('utf-8', 'replace'))
    for country in ('NL', 'US'):
        query = urllib.parse.urlencode({'term': f"{song['artist']} {song['title']}", 'entity': 'song', 'limit': 25,
                                        'country': country})
        preview = pick_preview(song, json.loads(read_url(f'https://itunes.apple.com/search?{query}'))['results'])
        if preview:
            (folder / 'source.m4a').write_bytes(read_url(preview))
            return folder / 'source.m4a', f"{song['artist']} – {song['title']}"
    raise SystemExit(f"[ears] Found no open preview of {song['artist']} – {song['title']}.")


def fetch(source, folder):
    if not re.match(r'https?://', source):
        path = Path(source).expanduser().resolve()
        if not path.is_file():
            raise SystemExit(f'[ears] No such file: {source}')
        return path
    if re.search(r'instagram\.com/share/', source):  # yt-dlp doesn't follow Instagram's share links
        source = follow_share(source)
    problem = ''
    for _ in range(3):  # Instagram often refuses the first try
        run = subprocess.run([sys.executable, '-m', 'yt_dlp', '-q', '--no-warnings', '--no-playlist', '-f',
                              'bestaudio/best', '-o', str(folder / 'source.%(ext)s'), '--', source],
                             capture_output=True, text=True)
        found = list(folder.glob('source.*'))
        if run.returncode == 0 and found:
            return found[0]
        problem = run.stderr.strip()[-500:]
    raise SystemExit(f'[ears] Could not download it: {problem}')


def load(path, start, end, folder):
    wav = folder / 'sound.wav'
    cut = (['-ss', str(start)] if start else []) + (['-to', str(end)] if end else [])
    run = subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', str(path), '-vn', '-ac', '1', '-ar',
                          str(CLAP_SR), str(wav)], capture_output=True, text=True)
    if run.returncode or not wav.exists():
        raise SystemExit(f'[ears] No sound found in it: {run.stderr.strip()[-300:]}')
    y, _ = librosa.load(wav, sr=None)
    if len(y) < 3 * CLAP_SR:
        raise SystemExit('[ears] That is under 3 seconds of sound, too short to say anything about.')
    if np.abs(y).max() < 1e-4:
        raise SystemExit('[ears] The sound is silent.')
    return y


# ---------- two ways in: sound, or notes from the listen-along page ----------

@dataclass
class Heard:
    """What the measuring works from. Loudness is mean square; `fps` is values per second."""
    seconds: float
    kick: np.ndarray       # loudness of the low end, fast enough to see each kick
    kick_fps: float
    onset: np.ndarray      # how much starts at each moment
    onset_fps: float
    low: np.ndarray        # loudness under 120 Hz, of everything, and over 2.5 kHz
    full: np.ndarray
    high: np.ndarray
    loud_fps: float
    chroma: np.ndarray     # 12 notes by time
    chroma_fps: float
    sounds: np.ndarray     # the picture in dB: low to high by time
    sound_hz: np.ndarray   # what each row of the picture is


def from_sound(y):
    low = sosfiltfilt(butter(4, [35, 120], 'bandpass', fs=SR, output='sos'), y)
    high = sosfiltfilt(butter(4, 2500, 'highpass', fs=SR, output='sos'), y)
    hop = SR // 10
    loud = lambda x: np.array([np.mean(x[i:i + hop] ** 2) for i in range(0, len(x), hop)])
    return Heard(
        seconds=len(y) / SR, kick=librosa.feature.rms(y=low, frame_length=1024, hop_length=128)[0] ** 2,
        kick_fps=SR / 128, onset=librosa.onset.onset_strength(y=y, sr=SR, hop_length=256), onset_fps=SR / 256,
        low=loud(low), full=loud(y), high=loud(high), loud_fps=10.0,
        chroma=librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y), sr=SR), chroma_fps=SR / 512,
        sounds=librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=SR, n_mels=128, fmin=30), ref=np.max),
        sound_hz=librosa.mel_frequencies(n_mels=128, fmin=30, fmax=SR / 2))


def from_notes(text):
    """Read a file from the listen-along page. Returns what was heard and the song's name."""
    try:
        first, head, data = text.strip().split('\n', 2)
        head, data = json.loads(head), base64.b64decode(data)
        if first.split() != ['LISTEN-ALONG', '1']:
            raise ValueError('unknown version')
        data = np.frombuffer(gzip.decompress(data) if head['packed'] == 'gzip' else data, np.uint8)
        kick, onset, rows = np.split(data[:sum(head['sizes'])], np.cumsum(head['sizes'])[:2])
        bands = int(head['bands'])
        rows = rows.reshape(-1, bands + 15).astype(float)
        fast = head['rate'] / head['hop']
        slow = fast / head['slow_every']
    except (ValueError, KeyError, TypeError, OSError, EOFError, ZeroDivisionError) as problem:
        raise SystemExit(f'[ears] That listen-along file is damaged or incomplete ({problem}).') from None
    power = lambda v: 10 ** ((v.astype(float) / 2.4 - 100) / 10)
    low, full, high = (power(rows[:, bands + i]) for i in (12, 13, 14))
    # Leave out the quiet before and after the song, if the room was clearly quieter than the music.
    level, a, b = db(np.sqrt(full)), 0, len(full)
    loudest = np.percentile(level, 95) if len(level) else -100
    if loudest < -75:
        raise SystemExit('[ears] The microphone heard almost nothing.')
    for flip in (False, True):
        side = level[::-1] if flip else level
        room = np.median(side[1:6])
        if room < loudest - 15:
            begin = int(np.argmax(side > room + 8))
            a, b = (a, b - begin) if flip else (max(begin - 1, 0), b)
    if (b - a) / slow < 10:
        raise SystemExit('[ears] There is less than 10 seconds of music in it.')
    fa, fb = int(a * head['slow_every']), int(b * head['slow_every'])
    audible = level[a:b] > loudest - 45
    edges = head['low_hz'] * (head['high_hz'] / head['low_hz']) ** (np.arange(bands + 1) / bands)
    sounds = rows[a:b, :bands].T / 2.4
    # Kicks are timed to the middle of the measuring window, which ends 1024 samples later.
    shift = round(1024 / head['hop'])
    return Heard(
        seconds=(b - a) / slow, kick=power(kick[fa + shift:fb + shift]), kick_fps=fast,
        onset=onset[fa + shift:fb + shift].astype(float), onset_fps=fast, low=low[a:b], full=full[a:b], high=high[a:b],
        loud_fps=slow, chroma=rows[a:b, bands:bands + 12].T / 255 * audible, chroma_fps=slow,
        sounds=sounds - sounds.max(), sound_hz=np.sqrt(edges[:-1] * edges[1:])), str(head.get('song', ''))[:120]


# ---------- measuring ----------

def grid_from(times):
    """Tempo from a list of hits: fit a straight line through the longest steady stretch."""
    if len(times) < 8:
        return None
    gaps = np.diff(times)
    typical = np.median(gaps)
    steady = np.abs(gaps - typical) < 0.03
    best, begin = (0, 0), 0
    for i, ok in enumerate([*steady, False]):
        if not ok:
            best = max(best, (i - begin, begin))
            begin = i + 1
    length, begin = best
    if length < 7:
        return None
    run = times[begin:begin + length + 1]
    return 60 / np.polyfit(np.arange(len(run)), run, 1)[0], float(steady.mean())


def find_pulse(onset, fps):
    """The tempo that keeps coming back over the whole song, and how far it beats every other tempo.

    A real beat also shows at half and double speed, so those count along.
    """
    size = 2 ** int(np.ceil(np.log2(len(onset) * 8)))
    strength = np.abs(np.fft.rfft((onset - onset.mean()) * np.hanning(len(onset)), size))
    tempos = np.arange(70, 180, 0.05)
    at = lambda bpm: np.interp(bpm / 60, np.arange(len(strength)) * fps / size, strength)
    score = at(tempos / 2) + at(tempos) + at(tempos * 2)
    best = int(np.argmax(score))
    others = score[np.abs(tempos / tempos[best] - 1) > 0.05]
    return float(tempos[best]), float(score[best] / max(others.max(), 1e-9))


def find_rhythm(heard):
    level, fps = np.sqrt(heard.kick), heard.kick_fps
    rise = np.maximum(np.diff(level), 0)
    peaks, _ = find_peaks(rise, height=rise.max() * 0.25, distance=int(0.2 * fps))
    kicks = peaks / fps
    fit_kick = grid_from(kicks)
    pulse, lead = find_pulse(heard.onset, heard.onset_fps)
    kick_steady = fit_kick is not None and fit_kick[1] > 0.7 and 70 <= fit_kick[0] <= 190
    if kick_steady:
        bpm, sure, how = fit_kick[0], 'high', 'steady kick'
    elif lead > PULSE_LEAD:
        bpm, sure, how = pulse, 'medium', 'one beat keeps coming back; could also be half or double this'
    else:
        bpm, sure, how = pulse, 'low', 'no steady beat; may be free'
    _, beats = librosa.beat.beat_track(onset_envelope=heard.onset, sr=heard.onset_fps, hop_length=1, bpm=bpm,
                                       units='time')
    return {'bpm': round(float(bpm), 1), 'sure': sure, 'how': how, 'kick_on_every_beat': bool(kick_steady),
            'kicks': kicks, 'beats': beats}


def find_key(chroma):
    mean = chroma.mean(axis=1)
    scores = sorted(((np.corrcoef(np.roll(shape, i), mean)[0, 1], f'{NOTES[i]} {kind}')
                     for i in range(12) for shape, kind in ((MAJOR, 'major'), (MINOR, 'minor'))), reverse=True)
    lead = scores[0][0] - scores[1][0]
    sure = 'high' if scores[0][0] > 0.75 and lead > 0.12 else 'medium' if lead > 0.05 else 'low'
    share = mean / mean.max()
    return {'key': scores[0][1], 'sure': sure, 'runner_up': scores[1][1],
            'notes': {n: round(float(v), 2) for n, v in zip(NOTES, share)}}


def find_bass(heard):
    """When the low end (kick and bass) is in: [(from, to), ...] in seconds."""
    fps, half = heard.loud_fps, max(int(heard.loud_fps / 2), 1)
    level = db(np.sqrt([np.mean(heard.low[max(0, i - half):i + half]) for i in range(len(heard.low))]))
    top = np.percentile(level, 95)
    if top < db(np.sqrt(np.mean(heard.full))) - 20:
        return []
    on, inside = np.zeros(len(level), bool), False
    for i, now in enumerate(level):  # easy to stay in, harder to come in: a wobble is not a drop
        inside = now > top - (18 if inside else 10)
        on[i] = inside
    edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
    spans = [[float(a / fps), float(min(b / fps, heard.seconds))] for a, b in zip(edges[::2], edges[1::2])]
    joined = []
    for span in spans:
        if joined and span[0] - joined[-1][1] < 1.5:
            joined[-1][1] = span[1]
        else:
            joined.append(span)
    return [(a, b) for a, b in joined if b - a >= 1.5]


def snap(t, hits, reach=0.8):
    """Move a rough moment to the drum hit nearest to it."""
    near = hits[np.abs(hits - t) < reach] if len(hits) else []
    return float(near[np.argmin(np.abs(near - t))]) if len(near) else t


def find_moments(heard, bass, kicks):
    """Entrances, drops and jumps in volume. `kicks` sharpens the timing; pass none if there is no steady kick."""
    end, fps, out = heard.seconds, heard.loud_fps, []
    for i, (a, b) in enumerate(bass):
        if a > 1:
            out.append((snap(a, kicks), 'the low end comes in' if i == 0 else 'the low end comes back'))
        if b < end - 1:
            back = bass[i + 1][0] if i + 1 < len(bass) else None
            last = [k for k in kicks if a <= k <= b + 0.8]
            out.append((float(last[-1]) if last else b, 'the low end drops out' +
                        (f' (for about {back - b:.0f}s)' if back else ' (for good)')))
    level = [db(np.sqrt(np.mean(heard.full[int(s * fps):int((s + 2) * fps)]))) for s in np.arange(0, end - 2, 1)]
    for s in range(2, len(level) - 2):
        change = level[s] - level[s - 2]
        if abs(change) >= 6 and level[max(s - 2, 0)] > -60 and all(abs(s - t) > 4 for t, _ in out):
            out.append((float(s), f'it gets clearly {"louder" if change > 0 else "quieter"} ({change:+.0f} dB)'))
    out += find_opening(heard, sorted(t for t, _ in out))
    return sorted(out)


def find_opening(heard, cuts):
    """Slow changes in brightness between two moments, like a filter that opens up."""
    fps, out, edges = heard.loud_fps, [], [0, *cuts, heard.seconds]
    for a, b in zip(edges, edges[1:]):
        if b - a < 12:
            continue
        thirds = [db(np.sqrt(np.mean(part)))
                  for part in np.array_split(heard.high[int((a + 1) * fps):int((b - 1) * fps)], 3)]
        change = thirds[2] - thirds[0]
        if abs(change) >= 6 and (thirds[1] - thirds[0]) * change > 0 and (thirds[2] - thirds[1]) * change > 0:
            out.append((a + 0.01, f'from here it slowly gets {"brighter" if change > 0 else "darker"} for '
                                  f'{b - a:.0f}s ({change:+.0f} dB in the high sounds)'))
    return out


def find_chords(heard, beats, sure):
    """One chord guess per bar of four beats. Plain major and minor only."""
    if sure == 'low' or len(beats) < 8:
        return []
    bars = beats[::4]
    shapes = [(np.roll([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], i), NOTES[i]) for i in range(12)]
    shapes += [(np.roll([1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0], i), NOTES[i] + 'm') for i in range(12)]
    out = []
    for a, b in zip(bars, bars[1:]):
        lo = int(a * heard.chroma_fps)
        part = heard.chroma[:, lo:max(int(b * heard.chroma_fps), lo + 1)].mean(axis=1)
        if part.std() < 1e-6:  # silence
            continue
        out.append((float(a), max((np.corrcoef(s, part)[0, 1], n) for s, n in shapes)[1]))
    return out


# ---------- recognising ----------

class SoundModel:
    """CLAP: turns sound and words into the same kind of numbers, so they can be compared."""

    def __init__(self, folder):
        import onnxruntime
        from tokenizers import Tokenizer
        options = onnxruntime.SessionOptions()
        options.log_severity_level = 3
        self.audio = onnxruntime.InferenceSession(str(folder / 'audio_model.onnx'), options)
        self.text = onnxruntime.InferenceSession(str(folder / 'text_model_quantized.onnx'), options)
        self.words = Tokenizer.from_file(str(folder / 'tokenizer.json'))

    @staticmethod
    def unit(x):
        return x / np.linalg.norm(x, axis=-1, keepdims=True)

    def hear(self, y):
        """One row of numbers per 10 seconds of 48 kHz sound, plus where each piece starts."""
        size, step = 10 * CLAP_SR, 5 * CLAP_SR
        starts = list(range(0, max(len(y) - size, 0) + 1, step))
        if len(y) > size and len(y) - size - starts[-1] > CLAP_SR:
            starts.append(len(y) - size)
        rows = []
        for s in starts:
            piece = y[s:s + size]
            if len(piece) < size:
                piece = np.tile(piece, size // len(piece) + 1)[:size]
            mel = librosa.feature.melspectrogram(y=piece, sr=CLAP_SR, n_fft=1024, hop_length=480, n_mels=64,
                                                 fmin=50, fmax=14000, pad_mode='reflect')
            logmel = librosa.power_to_db(mel, ref=1.0, amin=1e-10, top_db=None).T[None, None].astype(np.float32)
            rows.append(self.audio.run(None, {'input_features': logmel})[0][0])
        return self.unit(np.array(rows)), [s / CLAP_SR for s in starts]

    def read(self, lines):
        return self.unit(np.array([self.text.run(None, {'input_ids': np.array([self.words.encode(x).ids],
                                                                              dtype=np.int64)})[0][0] for x in lines]))


def recognise(model, heard, starts, choices):
    out = {}
    for group, (template, options) in choices.items():
        match = heard @ model.read([template.format(o) for o in options]).T
        overall = match.mean(axis=0)
        spread = overall.std() + 1e-9
        order = np.argsort(overall)[::-1]
        top = [{'what': options[i], 'match': round(float(overall[i]), 3),
                'stands_out': round(float((overall[i] - overall.mean()) / spread), 1)} for i in order[:6]]
        out[group] = {'top': top, 'over_time': [(s, [options[i] for i in np.argsort(row)[::-1][:2]])
                                                for s, row in zip(starts, match)]}
    return out


# ---------- drawing ----------

def draw(heard, moments, offset, title, path):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, axes = plt.subplots(4, 1, figsize=(14, 11), sharex=True, constrained_layout=True,
                             gridspec_kw={'height_ratios': [1, 3, 1.6, 1.4]})
    span = [offset, offset + heard.seconds]
    loud = np.sqrt(heard.full)
    axes[0].fill_between(np.linspace(*span, len(loud)), -loud, loud, color='#4a5568', linewidth=0)
    axes[0].set_ylabel('volume')
    rows = len(heard.sounds)
    axes[1].imshow(heard.sounds, origin='lower', aspect='auto', cmap='magma', vmin=-70, vmax=0, extent=[*span, 0, rows])
    marks = [100, 250, 500, 1000, 2000, 4000, 8000]
    axes[1].set_yticks([float(np.interp(m, heard.sound_hz, np.arange(rows) + 0.5)) for m in marks], [f'{m} Hz' for m in marks])
    axes[1].set_ylabel('low → high sounds')
    axes[2].imshow(heard.chroma, origin='lower', aspect='auto', cmap='viridis', extent=[*span, -0.5, 11.5])
    axes[2].set_yticks(range(12), NOTES, fontsize=8)
    axes[2].set_ylabel('notes')
    middle = np.maximum(heard.full - heard.low - heard.high, 0)
    smooth = np.ones(max(int(heard.loud_fps / 2), 1)) / max(int(heard.loud_fps / 2), 1)
    for name, band, colour in (('low (<120 Hz)', heard.low, '#c05621'), ('middle', middle, '#2b6cb0'),
                               ('high (>2.5 kHz)', heard.high, '#2f855a')):
        level = db(np.sqrt(np.convolve(band, smooth, mode='same'))) - db(np.sqrt(heard.full.max()))
        axes[3].plot(np.linspace(*span, len(level)), level, label=name, color=colour)
    axes[3].set(ylim=(-60, 3), ylabel='dB', xlabel='seconds')
    axes[3].legend(loc='lower right', ncol=3, fontsize=8)
    for t, _ in moments:
        for ax in axes:
            ax.axvline(offset + t, color='#e53e3e', linestyle='--', linewidth=1)
    axes[0].set_title(title)
    fig.savefig(path, dpi=100)
    plt.close(fig)


# ---------- telling ----------

def report(found, offset):
    rhythm, key = found['rhythm'], found['key']
    at = lambda t: clock(t + offset)
    lines = ['# What the ears heard', '', f"- **Length:** {clock(found['seconds'])}" +
             (f" (from {clock(offset)})" if offset else ''),
             f"- **Tempo:** {rhythm['bpm']} BPM (certainty {rhythm['sure']}: {rhythm['how']})" +
             (', kick on every beat' if rhythm['kick_on_every_beat'] else ''),
             f"- **Key:** {key['key']} (certainty {key['sure']}, next best {key['runner_up']})",
             '- **Notes used:** ' + ', '.join(f'{n} {v}' for n, v in sorted(key['notes'].items(), key=lambda p: -p[1])),
             '- **Low end is in:** ' + (', '.join(f'{at(a)}–{at(b)}' for a, b in found['bass']) or 'never, or barely'),
             f"- **Picture:** {found['picture']}", '', '## Moments (measured)', '']
    lines += [f'- {at(t)} ({t + offset:.1f}s): {what}' for t, what in found['moments']] or ['- No big changes.']
    if found['chords']:
        lines += ['', '## Chord per bar (rough; bar lines are a guess)', '',
                  ' | '.join(f'{at(t)} {c}' for t, c in found['chords'][:48])]
    if not found['recognised']:
        lines += ['', '_Heard through a microphone, as measurements only. Genre, instruments and mood were not judged._']
        return '\n'.join(lines)
    lines += ['', '## Recognised by the sound model (guesses, best first)', '',
              '_"stands out" is how far a guess sits above the other options: 2+ is strong, under 1.5 is weak._', '']
    for group, result in found['recognised'].items():
        lines.append(f'- **{group}:** ' + ', '.join(f"{t['what']} ({t['stands_out']})" for t in result['top']))
    lines += ['', '### Over time (10-second pieces)', '']
    count = len(next(iter(found['recognised'].values()))['over_time'])
    for i in range(count):
        when = next(iter(found['recognised'].values()))['over_time'][i][0]
        lines.append(f'- {at(when)}: ' + '; '.join(f"{g}: {' / '.join(r['over_time'][i][1])}"
                                                  for g, r in found['recognised'].items()))
    return '\n'.join(lines)


def measure(heard, folder, title, offset=0.0):
    rhythm = find_rhythm(heard)
    bass = find_bass(heard)
    moments = find_moments(heard, bass, rhythm['kicks'] if rhythm['kick_on_every_beat'] else np.array([]))
    picture = folder / 'picture.png'
    draw(heard, moments, offset, title, picture)
    return {'seconds': heard.seconds, 'rhythm': {k: v for k, v in rhythm.items() if k not in ('kicks', 'beats')},
            'key': find_key(heard.chroma), 'bass': bass, 'moments': moments,
            'chords': find_chords(heard, rhythm['beats'], rhythm['sure']), 'recognised': {}, 'picture': str(picture)}


def listen(y48, folder, title='', offset=0.0, questions=None, model=None):
    found = measure(from_sound(librosa.resample(y48, orig_sr=CLAP_SR, target_sr=SR)), folder, title, offset)
    model = model or SoundModel(Path(os.environ['EARS_MODELS']))
    heard, starts = model.hear(y48)
    choices = {**CHOICES, **({'your question': ('{}', questions)} if questions else {})}
    return {**found, 'recognised': recognise(model, heard, starts, choices)}


def is_notes(source):
    path = Path(source).expanduser()
    try:
        with open(path, 'rb') as file:
            return file.read(12) == b'LISTEN-ALONG'
    except (OSError, ValueError):
        return False


def seconds(text):
    total = 0.0
    for part in text.split(':'):
        total = total * 60 + float(part)
    return total


def main():
    ask = argparse.ArgumentParser(prog='listen.py', description='Listen to music from a link or a file.')
    ask.add_argument('source', help='link (YouTube, Instagram, SoundCloud, …) a sound/video file, or a listen-along file')
    ask.add_argument('--start', type=seconds, default=0, help='begin here, like 45 or 1:30')
    ask.add_argument('--end', type=seconds, help='stop here')
    ask.add_argument('--ask', help='your own options to choose between, separated by |')
    ask.add_argument('--out-dir', type=Path, help='where to put the picture and the data')
    a = ask.parse_args()
    if a.end and a.end <= a.start:
        ask.error('--end must be after --start')
    questions = [q.strip() for q in (a.ask or '').split('|') if q.strip()]
    if a.ask and len(questions) < 2:
        ask.error('--ask needs at least two options, like "happy | sad"')
    if a.out_dir:
        a.out_dir.mkdir(parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix='ears-', dir=a.out_dir)).resolve()
    if is_notes(a.source):
        heard, song = from_notes(Path(a.source).expanduser().read_text())
        found = measure(heard, folder, song or 'Heard through the listen-along page')
        (folder / 'heard.json').write_text(json.dumps(found, indent=1, default=float))
        print(report(found, 0) + (f'\n\nThe person typed this name for the song: "{song}"' if song else ''))
        return
    if not a.end:  # a long mix would take minutes and say little
        a.end, limited = a.start + 600, True
    else:
        limited = False
    title, preview = a.source, re.match(r'spotify:|https?://(open\.)?spotify\.', a.source)
    if preview:
        path, title = fetch_spotify(a.source, folder)
    else:
        path = fetch(a.source, folder)
    y = load(path, a.start, a.end, folder)
    found = listen(y, folder, title=title, offset=a.start, questions=questions)
    (folder / 'sound.wav').unlink()
    (folder / 'heard.json').write_text(json.dumps(found, indent=1, default=float))
    print(report(found, a.start))
    if preview:
        print(f'\n_This is {title}, but only a 30-second preview from Apple. The times are times in the preview, and '
              'the rest of the song was not heard._')
    if limited and len(y) >= 599 * CLAP_SR:
        print('\n_Only the first 10 minutes were heard. Use --start and --end for the rest._')


if __name__ == '__main__':
    main()
