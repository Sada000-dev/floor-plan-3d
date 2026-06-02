#!/usr/bin/env python3
# 家具GLBをbase64でHTMLの <script id="model-data"> に注入する（単一HTML化）
import base64, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# 対象HTMLは引数で指定可（既定は両方）。例: python build_inline.py index.html
TARGETS = sys.argv[1:] or ['kusui-house-tour.html', 'index.html']
MODELS_DIR = os.path.join(HERE, 'assets', 'models')

def build(fname):
  HTML = os.path.join(HERE, fname)
  if not os.path.exists(HTML):
    print('skip (not found):', fname); return
  html = open(HTML, encoding='utf-8').read()
  used = sorted(set(re.findall(r"place\('([A-Za-z0-9_]+)'", html)))
  data, missing = {}, []
  for name in used:
    fp = os.path.join(MODELS_DIR, name + '.glb')
    if not os.path.exists(fp): missing.append(name); continue
    data[name] = base64.b64encode(open(fp,'rb').read()).decode('ascii')
  if missing: print('WARN missing GLB in', fname, ':', missing, file=sys.stderr)
  payload = 'window.__MODELS={' + ''.join(f'"{k}":"{v}",' for k,v in data.items()) + '};'
  html2 = re.sub(r'<script id="model-data">.*?</script>',
                 '<script id="model-data">'+payload+'</script>', html, count=1, flags=re.S)
  open(HTML,'w',encoding='utf-8').write(html2)
  print(f'{fname}: injected {len(data)} models, base64 {sum(len(v) for v in data.values())/1024:.0f} KB, html {len(html2)/1024:.0f} KB')

for t in TARGETS:
  build(t)
