#!/usr/bin/env python3
"""Listen to music. Give it a link or a file; it prints a report and draws a picture.

This launcher only needs Python itself. The first run makes a private environment and
downloads the sound model (about 410 MB) to ~/.cache/ears; later runs reuse both.
"""
import hashlib
import os
import subprocess
import sys
import urllib.request
import venv
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOME = Path(os.environ.get('EARS_HOME', Path.home() / '.cache' / 'ears'))
REPO = 'https://huggingface.co/Xenova/larger_clap_music_and_speech/resolve/e9fd5ac1dbf3280936a7fc3ec8a020453ff184db/'
MODELS = {
    'audio_model.onnx': ('onnx/audio_model.onnx', '3ecc72d27740e2a09ced20cf22fd6244122e5e506008763a0f368b3b4ff6eac8'),
    'text_model_quantized.onnx': ('onnx/text_model_quantized.onnx', '8f9f29c5f6adee917553d4b3a70729c731c0d18b88efca0ae67c1a1fc278f3b6'),
    'tokenizer.json': ('tokenizer.json', 'dc239041d98de27ffc3975473a1a23e3db4c937b23c138c38bbc66588bd247e5'),
}


def say(text):
    print(f'[ears] {text}', file=sys.stderr, flush=True)


def ensure_python():
    wanted = (HERE / 'requirements.txt').read_text()
    python = HOME / 'venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
    stamp = HOME / 'venv' / 'installed.txt'
    if python.exists() and stamp.exists() and stamp.read_text() == wanted:
        return python
    say('first run: installing the audio tools…')
    venv.create(HOME / 'venv', with_pip=True)
    subprocess.run([python, '-m', 'pip', 'install', '-q', '--disable-pip-version-check',
                    '-r', HERE / 'requirements.txt'], check=True)
    stamp.write_text(wanted)
    return python


def ensure_models():
    folder = HOME / 'models'
    folder.mkdir(parents=True, exist_ok=True)
    for name, (path, sha) in MODELS.items():
        target = folder / name
        if target.exists():
            continue
        say(f'downloading {name}…')
        part = target.with_suffix('.part')
        digest = hashlib.sha256()
        with urllib.request.urlopen(REPO + path, timeout=60) as reply, open(part, 'wb') as out:
            while block := reply.read(1 << 20):
                digest.update(block)
                out.write(block)
        if digest.hexdigest() != sha:
            part.unlink()
            raise SystemExit(f'[ears] {name} did not match its checksum, so it was thrown away.')
        part.replace(target)
    return folder


if __name__ == '__main__':
    env = {**os.environ, 'EARS_MODELS': str(ensure_models())}
    job = ['test_ears.py'] if sys.argv[1:] == ['--self-test'] else ['ears.py', *sys.argv[1:]]
    raise SystemExit(subprocess.run([ensure_python(), HERE / job[0], *job[1:]], env=env).returncode)
