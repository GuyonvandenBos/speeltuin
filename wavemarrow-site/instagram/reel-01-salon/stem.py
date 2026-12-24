"""Voice-over met Piper (gratis, lokaal; stemmen pim en alex zijn CC0).
Nodig: pip install piper-tts, en het stemmodel van huggingface.co/rhasspy/piper-voices (nl/nl_NL/<stem>/medium).
Gebruik: python3 stem.py <model.onnx> <uit.wav>"""
import subprocess, sys, tempfile, wave, os
import numpy as np
REGELS = [  # (start in s, uiterste eind in s, tekst)
    (.15, 3.0, "Mist jouw salonwebsite deze vijf?"),
    (3.25, 7.0, "Eén. Online boeken, ook 's avonds laat."),
    (7.25, 11.0, "Twee. Een duidelijke prijslijst, met een boekknop."),
    (11.25, 15.0, "Drie. Bellen en appen met één tik."),
    (15.25, 19.0, "Vier. Openingstijden en route bovenaan."),
    (19.25, 23.0, "Vijf. Foto's van je eigen werk."),
    (23.2, 27.7, "Dit ook? Stuur me een bericht voor een gratis voorbeeld."),
]
def spreek(tekst, tempo):
    f = tempfile.mktemp(suffix='.wav')
    subprocess.run([sys.executable, '-m', 'piper', '-m', sys.argv[1], '-f', f, '--length-scale', str(tempo), '--sentence-silence', '0.12'], input=tekst, text=True, check=True, stderr=subprocess.DEVNULL)
    with wave.open(f) as w: r = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32768
    os.remove(f); i = np.where(abs(a) > .01)[0]
    return a[max(0, i[0] - 300):i[-1] + 1200], r
uit = None
for start, eind, tekst in REGELS:
    tempo = 1.0
    while True:
        a, r = spreek(tekst, tempo)
        if len(a) / r <= eind - start or tempo < .7: break
        tempo -= .05
    if uit is None: uit = np.zeros(r * 28)
    i = int(start * r); a = a[:len(uit) - i]; uit[i:i + len(a)] += a
    print(f'{start:5.2f}-{start + len(a)/r:5.2f} (max {eind}) tempo {tempo:.2f}  {tekst}')
uit *= .85 / abs(uit).max()
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(r); w.writeframes((uit * 32767).astype('<i2').tobytes())
