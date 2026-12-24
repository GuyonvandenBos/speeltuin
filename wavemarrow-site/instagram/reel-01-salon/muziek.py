"""Maakt de eigen, rechtenvrije muziek en tikgeluiden bij de reel (28 s, 120 bpm)."""
import sys, wave
import numpy as np
R, D = 44100, 28
out = np.zeros(R * D + R)
rng = np.random.default_rng(1)
def add(t, s, g):
    i = int(t * R); s = s[:len(out) - i]; out[i:i + len(s)] += s * g
def tm(d): return np.arange(int(d * R)) / R
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def pluck(m, d=.5):
    t = tm(d); f = hz(m)
    return (np.sin(2*np.pi*f*t) + .35*np.sin(4*np.pi*f*t) + .12*np.sin(6*np.pi*f*t)) * np.exp(-t*8) * np.minimum(1, t/.004)
t = tm(.3); kick = np.sin(2*np.pi*(48*t + 5*(1-np.exp(-t*30)))) * np.exp(-t*13)
t = tm(.06); hat = np.diff(rng.standard_normal(len(t)+1)) * np.exp(-t*80)
t = tm(.16); clap = np.diff(rng.standard_normal(len(t)+1)) * np.exp(-t*28)
CH = [(57,60,64,67), (53,57,60,64), (48,55,60,64), (55,59,62,67)]
for bar in range(13):
    ch = CH[bar % 4]; T = bar * 2
    for b in range(4):
        add(T + b*.5, kick, .5)
        add(T + b*.5 + .25, hat, .06)
        if b % 2 and bar: add(T + b*.5, clap, .1)
    for i, k in enumerate((0, .75, 1, 1.75)):
        add(T + k, pluck(ch[0]-12 if ch[0] > 50 else ch[0], .45), .3)
    for i, k in enumerate((0, .25, .5, .75, 1, 1.25, 1.5, 1.75)):
        add(T + k, pluck(ch[(i*3) % 4] + 12), .11)
for m in (57, 60, 64, 72): add(26, pluck(m, 1.9), .16)
t = tm(.05); tap = np.sin(2*np.pi*1500*t) * np.exp(-t*90)
for x in (4.1, 4.9, 11.95): add(x, tap, .35)
for x in (5.35, 12.5, 13.3): add(x, pluck(84), .2); add(x+.09, pluck(88), .2)
out = np.tanh(out[:R*D] * 1.1); out *= .8 / abs(out).max()
f = int(.8*R); out[-f:] *= np.linspace(1, 0, f)
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((out*32767).astype('<i2').tobytes())
