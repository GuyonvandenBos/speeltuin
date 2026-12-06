#!/usr/bin/env bash
# Bouwt en deployt IJzer naar Cloudflare. Vereist een Cloudflare API-token (Workers + KV bewerken) in CLOUDFLARE_API_TOKEN.
set -euo pipefail
cd "$(dirname "$0")"
npm test
npm run deploy
