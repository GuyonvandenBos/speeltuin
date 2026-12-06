#!/usr/bin/env bash
# Meldt alle pagina's uit de sitemaps van wavemarrow.nl en wavemarrow.com aan bij IndexNow (Bing, Yandex, Seznam e.a.). Draai na een deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
KEY=$(python3 -c "import re;print(re.search(r\"INDEXNOW_KEY = '([0-9a-f]+)'\", open('build.py').read()).group(1))")
for HOST in wavemarrow.nl wavemarrow.com; do
  URLS=$(curl -s "https://$HOST/sitemap.xml" | grep -o '<loc>[^<]*' | sed 's/<loc>//' | python3 -c "import sys,json;print(json.dumps([l.strip() for l in sys.stdin if l.strip()]))")
  curl -s -o /dev/null -w "IndexNow $HOST: HTTP %{http_code}\n" -X POST https://api.indexnow.org/indexnow -H 'content-type: application/json; charset=utf-8' \
    -d "{\"host\":\"$HOST\",\"key\":\"$KEY\",\"keyLocation\":\"https://$HOST/$KEY.txt\",\"urlList\":$URLS}"
done
