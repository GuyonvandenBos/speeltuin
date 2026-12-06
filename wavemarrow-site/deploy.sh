#!/usr/bin/env bash
# Bouwt en deployt de Wavemarrow-website naar Cloudflare.
# Vereist een Cloudflare API-token (Workers bewerken) in CLOUDFLARE_API_TOKEN.
set -euo pipefail
cd "$(dirname "$0")"
python3 build.py
npx wrangler deploy
