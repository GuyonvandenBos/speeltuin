#!/usr/bin/env bash
# Meldt alle pagina's uit de sitemap aan bij IndexNow (Bing, Yandex, Seznam e.a.). Draai na een deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
KEY=$(python3 -c "import re;print(re.search(r\"INDEXNOW_KEY = '([0-9a-f]+)'\", open('build.py').read()).group(1))")
URLS=$(curl -s https://wavemarrow.nl/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//' | python3 -c "import sys,json;print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))")
curl -s -o /dev/null -w "IndexNow: HTTP %{http_code}\n" -X POST https://api.indexnow.org/indexnow -H 'content-type: application/json; charset=utf-8' \
  -d "{\"host\":\"wavemarrow.nl\",\"key\":\"$KEY\",\"keyLocation\":\"https://wavemarrow.nl/$KEY.txt\",\"urlList\":$URLS}"
