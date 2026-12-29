"""Checks the ears against sounds whose answers are known. Run: listen.py --self-test"""
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import librosa
import numpy as np

import ears

SR = ears.SR


def heard(y):
    return ears.from_sound(y)


def song(bpm, root, minor=False, seconds=40, kick=((0, 999),), opening=False):
    """A small song: chords all the way through, a kick on every beat inside the `kick` spans."""
    t = np.arange(int(seconds * SR)) / SR
    y, beat = np.zeros_like(t), 60 / bpm
    third = 3 if minor else 4
    chords = [(0, third), (5, third), (7, 4), (0, third)]  # i-iv-V-i or I-IV-V-I
    for bar in range(int(seconds / (4 * beat)) + 1):
        base, up = chords[bar % 4]
        on = (t >= bar * 4 * beat) & (t < (bar + 1) * 4 * beat)
        for step in (0, up, 7):
            f = librosa.midi_to_hz(60 + (root + base) % 12 + step)
            y[on] += 0.06 * (np.sin(2 * np.pi * f * t[on]) + 0.3 * np.sin(4 * np.pi * f * t[on]))
    s = np.arange(int(0.18 * SR)) / SR
    thump = 0.7 * np.sin(2 * np.pi * (50 * s + 3 * (1 - np.exp(-s * 40)))) * np.exp(-s * 18)
    for k in np.arange(0, seconds - 0.2, beat):
        if any(a <= k < b for a, b in kick):
            i = int(round(k * SR))
            y[i:i + len(thump)] += thump
    if opening:
        y += np.random.default_rng(1).normal(size=len(t)) * 0.002 * 10 ** (t / seconds)
    return y


class Measuring(unittest.TestCase):
    def test_tempo(self):
        for bpm in (84, 100, 123, 124, 140.5, 174):
            with self.subTest(bpm=bpm):
                found = ears.find_rhythm(heard(song(bpm, 0)))
                self.assertAlmostEqual(found['bpm'], bpm, delta=0.2)
                self.assertEqual(found['sure'], 'high')

    def test_key(self):
        for root, minor, name in ((0, False, 'C major'), (9, True, 'A minor'), (3, False, 'Eb major'),
                                  (6, True, 'F# minor')):
            with self.subTest(key=name):
                self.assertEqual(ears.find_key(heard(song(110, root, minor, 20)).chroma)['key'], name)

    def test_low_end_comes_and_goes(self):
        y = heard(song(120, 0, seconds=50, kick=((12, 30), (36, 99))))
        kicks = ears.find_rhythm(y)['kicks']
        moments = [(t, what) for t, what in ears.find_moments(y, ears.find_bass(y), kicks) if 'low end' in what]
        self.assertEqual([what.split(' (')[0] for _, what in moments],
                         ['the low end comes in', 'the low end drops out', 'the low end comes back'])
        for (t, _), expected in zip(moments, (12, 29.5, 36)):
            self.assertAlmostEqual(t, expected, delta=0.15)

    def test_slow_opening(self):
        said = lambda y: any('brighter' in what for _, what in ears.find_moments(heard(y), [], np.array([])))
        self.assertTrue(said(song(120, 0, opening=True)))
        self.assertFalse(said(song(120, 0)))

    def test_a_wobble_is_not_a_drop(self):
        t = np.arange(30 * SR) / SR
        wobble = 10 ** ((-6 + 6 * np.sin(2 * np.pi * t / 5)) / 20)  # up and down by 12 dB
        self.assertEqual(len(ears.find_bass(heard(0.5 * np.sin(2 * np.pi * 70 * t) * wobble))), 1)

    def test_does_not_invent_a_beat(self):
        t = np.arange(20 * SR) / SR
        for name, y in (('long tone', 0.2 * np.sin(2 * np.pi * 440 * t)),
                        ('noise', np.random.default_rng(0).normal(size=len(t)) * 0.1)):
            with self.subTest(sound=name):
                found = ears.find_rhythm(heard(y))
                self.assertFalse(found['kick_on_every_beat'])
                self.assertNotEqual(found['sure'], 'high')

    def test_refuses_nothing(self):
        import soundfile
        with tempfile.TemporaryDirectory() as folder:
            for name, y in (('silent', np.zeros(SR * 5)), ('short', np.ones(SR) * 0.1)):
                path = Path(folder) / f'{name}.wav'
                soundfile.write(path, y, SR)
                with self.subTest(file=name), self.assertRaises(SystemExit):
                    ears.load(path, 0, None, Path(folder))
            with self.assertRaises(SystemExit):
                ears.fetch('not-here.mp3', Path(folder))


class Spotify(unittest.TestCase):
    song = {'title': 'Outro', 'artist': 'M83', 'seconds': 247}

    def result(self, **changes):
        return {'artistName': 'M83', 'trackName': 'Outro', 'trackTimeMillis': 247027, 'previewUrl': 'yes', **changes}

    def test_reads_the_page(self):
        page = ('<meta property="og:title" content="Don&#x27;t Stop"/><meta name="music:duration" content="193"/>'
                '<meta name="music:musician_description" content="Fleetwood Mac"/>')
        self.assertEqual(ears.spotify_song(page), {'title': "Don't Stop", 'artist': 'Fleetwood Mac', 'seconds': 193})
        with self.assertRaises(SystemExit):
            ears.spotify_song('<html></html>')

    def test_only_accepts_the_same_recording(self):
        self.assertEqual(ears.pick_preview(self.song, [self.result()]), 'yes')
        for name, changes in (('cover', {'artistName': 'Mermaid Rainbow Delight', 'trackName': 'Outro (M83 Cover)'}),
                              ('other length', {'trackTimeMillis': 300000}), ('other song', {'trackName': 'Wait'}),
                              ('no title', {'trackName': ''}), ('no preview', {'previewUrl': None})):
            with self.subTest(result=name):
                self.assertIsNone(ears.pick_preview(self.song, [self.result(**changes)]))

    def test_refuses_playlists(self):
        with self.assertRaises(SystemExit):
            ears.fetch_spotify('https://open.spotify.com/playlist/abc', Path('.'))


NOTES_JS = Path(__file__).resolve().parents[4] / 'listen-along' / 'notes.js'
PLAY = """
const { Notes } = require(process.argv[1]), b = require('fs').readFileSync(0), notes = new Notes(48000);
const y = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
for (let i = 0; i < y.length; i += 2048) notes.add(y.subarray(i, i + 2048));
notes.file('A test').then(text => process.stdout.write(text));
"""


@unittest.skipUnless(shutil.which('node') and NOTES_JS.exists(), 'needs Node and the listen-along page')
class ListeningAlong(unittest.TestCase):
    """The web page's own code does the listening; the ears read what it wrote."""

    def notes(self, y):
        y = librosa.resample(y, orig_sr=SR, target_sr=48000).astype(np.float32)
        return subprocess.run(['node', '-e', PLAY, str(NOTES_JS)], input=y.tobytes(), capture_output=True,
                              check=True).stdout.decode()

    def test_hears_the_same_as_the_ears(self):
        room = np.random.default_rng(2).normal(size=3 * SR) * 1e-4
        y = np.r_[room, song(124, 9, minor=True, seconds=50, kick=((12, 30), (36, 99))), room]
        found, name = ears.from_notes(self.notes(y))
        self.assertEqual(name, 'A test')
        self.assertAlmostEqual(found.seconds, 50, delta=0.9)  # the quiet before and after is left out
        rhythm = ears.find_rhythm(found)
        self.assertAlmostEqual(rhythm['bpm'], 124, delta=0.3)
        self.assertEqual(ears.find_key(found.chroma)['key'], 'A minor')
        moments = [(t, w) for t, w in ears.find_moments(found, ears.find_bass(found), rhythm['kicks']) if 'low end' in w]
        self.assertEqual(len(moments), 3, moments)
        for (t, _), expected in zip(moments, (12.1, 29.5, 36.3)):
            self.assertAlmostEqual(t, expected, delta=0.4)

    def test_refuses_bad_files(self):
        good = self.notes(song(120, 0, seconds=15))
        head, rest = good.split('\n', 1)
        for name, text in (('cut off', good[:len(good) // 2]), ('other version', 'LISTEN-ALONG 9\n' + rest),
                           ('empty', 'LISTEN-ALONG 1'), ('silence', self.notes(np.zeros(15 * SR))),
                           ('too short', self.notes(song(120, 0, seconds=5)))):
            with self.subTest(file=name), self.assertRaises(SystemExit):
                ears.from_notes(text)


class Recognising(unittest.TestCase):
    """Real recordings, downloaded once from librosa.org."""

    def test_real_recordings(self):
        model = ears.SoundModel(Path(os.environ['EARS_MODELS']))
        for name, group, expected in (('trumpet', 'sounds', 'a trumpet'), ('vibeace', 'genre', 'jazz'),
                                      ('brahms', 'sounds', 'violins and strings'),
                                      ('brahms', 'genre', 'classical orchestral')):
            with self.subTest(recording=name, group=group):
                try:
                    path = librosa.ex(name, hq=True)
                except Exception as problem:
                    self.skipTest(f'could not download the recording: {problem}')
                y, _ = librosa.load(path, sr=ears.CLAP_SR, duration=30)
                heard, starts = model.hear(y)
                found = ears.recognise(model, heard, starts, {group: ears.CHOICES[group]})
                self.assertEqual(found[group]['top'][0]['what'], expected)


if __name__ == '__main__':
    unittest.main(verbosity=2)
