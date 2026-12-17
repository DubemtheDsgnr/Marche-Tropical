import json, re, polib, html
d = json.load(open('export.json'))['data']
DICT = d['dict']
MAP = {}
for k, v in DICT.items():
    if isinstance(v, list) and len(v) >= 2: MAP[k.strip()] = v
for r in d['recipes']:
    for f in ('n', 'd'):
        MAP.setdefault(r['en'][f], [r['fr'][f], r['de'][f]])
    for f in ('o', 's'):
        for a, b, c in zip(r['en'][f], r['fr'][f], r['de'][f]): MAP.setdefault(a, [b, c])
try: MAP.update({k: v for k, v in json.load(open('manual.json')).items()})
except FileNotFoundError: pass
def norm(s): return re.sub(r'\s+', ' ', html.unescape(s)).strip()
NMAP = {norm(k): v for k, v in MAP.items()}
TPLS = []
for k, v in d['tpl'].items():
    if isinstance(v, list) and '{' in v[0]:
        names = re.findall(r'\{(\w+)\}', v[0])
        rx = '^' + re.escape(v[0]) + '$'
        for nm in names: rx = rx.replace(re.escape('{' + nm + '}'), '(?P<' + nm + '>.+?)')
        TPLS.append((re.compile(rx), v))
PASS = set(json.load(open('pass.json'))) if __import__('os').path.exists('pass.json') else set()
def tpl(n, L):
    for rx, v in TPLS:
        m = rx.match(n)
        if m: return v[L + 1].format(**m.groupdict()) if False else re.sub(r'\{(\w+)\}', lambda x: m.group(x.group(1)), v[L + 1])
    return None
def one(n, L):
    if n in NMAP: return NMAP[n][L]
    if n in PASS: return n
    t = tpl(n, L)
    if t is not None: return t
    if n.endswith(' →'):
        b = one(n[:-2], L)
        if b is not None: return b + ' →'
    if n.endswith(' ·'):
        b = one(n[:-2], L)
        if b is not None: return b + ' ·'
    if ' · ' in n:
        bits = [one(b, L) for b in n.split(' · ')]
        if None not in bits: return ' · '.join(bits)
    return None
def piece(t, L):
    n = norm(t)
    if not n or not re.search(r'[A-Za-zÀ-ÿ]', n): return t
    o = one(n, L)
    if o is not None:
        lead = t[:len(t) - len(t.lstrip())]; trail = t[len(t.rstrip()):]
        return lead + o + trail
    if False: 
        lead = t[:len(t) - len(t.lstrip())]; trail = t[len(t.rstrip()):]
        return lead + NMAP[n][L] + trail
    return None
def tr(term, L):
    o = one(norm(term), L)
    if o is not None and '<' not in term: return o if o != norm(term) else ''
    parts = re.split(r'(<[^>]+>)', term)
    out = []
    for p in parts:
        if p.startswith('<'): out.append(p); continue
        x = piece(p, L)
        if x is None: return None
        out.append(x)
    res = ''.join(out)
    return res if res != term else ''
pot = polib.pofile('mt.pot')
miss = []
for L, code, name in ((0, 'fr', 'French'), (1, 'de', 'German')):
    po = polib.POFile(); po.metadata = {'Project-Id-Version': 'Odoo 19.0', 'Language': code, 'MIME-Version': '1.0', 'Content-Type': 'text/plain; charset=UTF-8', 'Content-Transfer-Encoding': ''}
    for e in pot:
        t = tr(e.msgid, L)
        if t is None:
            if L == 0: miss.append(e.msgid)
            t = ''
        po.append(polib.POEntry(msgid=e.msgid, msgstr=t, occurrences=e.occurrences, comment=e.comment, tcomment=e.tcomment, flags=e.flags))
    po.save(f'{code}.po')
json.dump(miss, open('missing.json', 'w'), ensure_ascii=False, indent=0)
print('missing', len(miss))
