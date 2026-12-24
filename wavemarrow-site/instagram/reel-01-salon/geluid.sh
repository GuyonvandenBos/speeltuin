#!/bin/sh
# Zet muziek en voice-over onder een video; de muziek zakt weg als er gesproken wordt.
# Gebruik: ./geluid.sh <beeld.mp4> <stem.wav|mp3> <uit.mp4>
set -e
cd_="$(cd "$(dirname "$0")" && pwd)"; m="$(mktemp -d)"; trap 'rm -rf "$m"' EXIT
python3 "$cd_/muziek.py" "$m/muziek.wav"
ffmpeg -y -v error -i "$1" -i "$m/muziek.wav" -i "$2" -filter_complex \
 "[2:a]aresample=48000,highpass=f=80,acompressor=threshold=-20dB:ratio=3:makeup=2,apad,asplit[s1][s2];[1:a]aresample=48000,volume=0.38[mu];[mu][s1]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=300[d];[d][s2]amix=inputs=2:normalize=0:duration=first,volume=5dB,alimiter=limit=0.8:level=false[a]" \
 -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -t 28 -movflags +faststart "$3"
