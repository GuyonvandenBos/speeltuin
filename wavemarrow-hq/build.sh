#!/usr/bin/env bash
# Bouwt Wavemarrow HQ uit app.html + js/*.js.
#   dist/artifact.html  -> de pagina zoals hij als Claude-artifact wordt gepubliceerd (zonder <html>-skelet)
#   index.html          -> losse pagina voor GitHub Pages / lokaal openen
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
python3 - <<'PY'
import pathlib
js = '\n'.join(p.read_text(encoding='utf-8') for p in sorted(pathlib.Path('js').glob('*.js')))
src = pathlib.Path('app.html').read_text(encoding='utf-8')
assert '<!--APP_JS-->' in src
# Een </script> in de code zou het script-blok afbreken.
assert '</script' not in js.lower(), 'script bevat </script'
page = src.replace('<!--APP_JS-->', '<script>\n' + js + '\n</script>')
pathlib.Path('dist/artifact.html').write_text(page, encoding='utf-8')
reset = (':root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
         'body{margin:0;font:14px/1.5 system-ui,sans-serif}img{max-width:100%}[hidden]{display:none!important}')
full = ('<!doctype html><html lang="nl"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<style>' + reset + '</style></head><body>' + page + '</body></html>\n')
pathlib.Path('index.html').write_text(full, encoding='utf-8')
print('dist/artifact.html', len(page), 'bytes; index.html', len(full), 'bytes')
PY
