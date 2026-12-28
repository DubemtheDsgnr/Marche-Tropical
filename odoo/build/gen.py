#!/usr/bin/env python3
"""Generate the Odoo 19 module `marche_tropical_site` from the redesign.

Input: export.json (rendered sections of the redesign, English) + the repo's CSS.
Output: /home/claude/marche-tropical/odoo/marche_tropical_site
"""
import base64, hashlib, json, os, re, shutil, sys
from bs4 import BeautifulSoup, NavigableString, Comment
from lxml import etree, html as lhtml

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
MOD = 'marche_tropical_site'
OUT = f'{REPO}/odoo/{MOD}'
STATIC = f'/{MOD}/static'
D = json.load(open(os.path.join(HERE, 'export.json')))
DATA = D['data']
PRODS = DATA['prods']           # index -> product meta (tid = Odoo product.template id)
IMG = DATA['IMG']               # key -> data URI (product cut outs)
RECIPES = DATA['recipes']

CAT_URL = {
    'Spices & Seasoning': '/shop/category/spices-seasoning-3',
    'Rice, Pasta & Noodles': '/shop/category/rice-pasta-noodles-10',
    'Gari & Fufu': '/shop/category/gari-14',
    'Drinks': '/shop/category/drinks-5',
    'Sauces & Marinades': '/shop/category/sauce-31',
    'Beans': '/shop/category/beans-19',
    'Canned': '/shop/category/canned-15',
    'Hair, Beauty & Health': '/shop/category/hair-beauty-health-7',
    'Coconut Milk': '/shop/category/coconut-milk-37',
    'Flour & Grains': '/shop/category/flour-grains-6',
    'Sweets & Snacks': '/shop/category/sweets-and-snacks-24',
    'Tea & Coffee': '/shop/category/tea-and-coffee-23',
    'Dried Herbs': '/shop/category/dried-herbs-47',
}
KITCHEN_URL = {'Asian': '/shop/category/asian-51'}
ROUTE_URL = {
    '#home': '/', '#recipes': '/recipes', '#delivery': '/delivery', '#about': '/our-store',
    '#terms': '/terms-conditions', '#contact': '/contact-us', '#cart': '/shop/cart', '#account': '/my',
    '#wishlist': '/my', '#checkout': '/shop/checkout', '#zoneCheck': '/delivery#zoneCheck',
}

# ---------------------------------------------------------------- helpers
written_imgs = {}


def save_data_uri(uri, name=None):
    m = re.match(r'data:image/(\w+);base64,(.*)', uri, re.S)
    if not m:
        return uri
    ext = {'jpeg': 'jpg', 'svg+xml': 'svg'}.get(m.group(1), m.group(1))
    raw = base64.b64decode(m.group(2))
    key = name or hashlib.sha1(raw).hexdigest()[:10]
    key = re.sub(r'[^a-z0-9_-]+', '-', key.lower()).strip('-')
    path = f'img/{key}.{ext}'
    if path not in written_imgs:
        os.makedirs(f'{OUT}/static/img', exist_ok=True)
        open(f'{OUT}/static/{path}', 'wb').write(raw)
        written_imgs[path] = 1
    return f'{STATIC}/{path}'


IMG_KEY_BY_URI = {v: k for k, v in IMG.items()}


IDX_BY_IMGKEY = {}
for _i, _p in enumerate(PRODS):
    if _p['img']:
        IDX_BY_IMGKEY.setdefault(_p['img'], _i)


def img_src(uri):
    # A product cut out from the design is swapped for that product's own photo in Odoo.
    key = IMG_KEY_BY_URI.get(uri)
    if key in IDX_BY_IMGKEY:
        return f"/web/image/product.template/{PRODS[IDX_BY_IMGKEY[key]]['tid']}/image_512"
    return save_data_uri(uri, key)


def prod_img(i):
    # Product pictures always come from the product in Odoo, so they match the inventory.
    return f"/web/image/product.template/{PRODS[i]['tid']}/image_512"


def prod_url(i):
    return f"/shop/product-{PRODS[i]['tid']}"


def map_link(a):
    href = a.get('href', '')
    if not href.startswith('#'):
        return
    if a.has_attr('data-rid'):
        a['href'] = f"/recipes/{a['data-rid']}"
    elif a.has_attr('data-pid'):
        a['href'] = prod_url(int(a['data-pid']))
    elif a.get('data-cat'):
        a['href'] = CAT_URL.get(a['data-cat'], '/shop')
    elif a.get('data-kitchen'):
        a['href'] = KITCHEN_URL.get(a['data-kitchen'], '/shop')
    elif a.has_attr('data-deal'):
        a['href'] = '/shop/category/rice-pasta-noodles-10'
    elif href == '#shop':
        a['href'] = '/shop'
    elif href == '#product':
        a['href'] = '/shop'
    else:
        a['href'] = ROUTE_URL.get(href, '/')
    for k in ('data-rid', 'data-pid', 'data-cat', 'data-kitchen', 'data-deal'):
        if a.has_attr(k):
            del a[k]


def clean(soup):
    for c in soup.find_all(string=lambda s: isinstance(s, Comment)):
        c.extract()
    for el in soup.find_all(True):
        for att in ('onerror', 'onload', 'data-drawn', 'data-fb'):
            if el.has_attr(att):
                del el[att]
        cls = el.get('class')
        if cls:
            cls = [c for c in cls if c not in ('off', 'in', 'swap')]
            if cls:
                el['class'] = cls
            else:
                del el['class']
        if el.name == 'img' and el.get('src', '').startswith('data:'):
            el['src'] = img_src(el['src'])
        if el.name in ('img', 'source', 'video'):
            for att in ('src', 'poster'):
                if el.get(att, '').startswith('media/'):
                    el[att] = f"{STATIC}/{el[att]}"
        if el.name == 'a':
            map_link(el)
        if el.name == 'button' and el.has_attr('data-rid'):
            el.name = 'a'
            map_link(el)
    return soup


def qweb_cards(var, tids_expr, style='pt', extra=''):
    """QWeb that renders live Odoo products (published, sellable) in the redesign's card markup."""
    return f'<t t-call="{MOD}.cards"><t t-set="tids" t-value="{tids_expr}"/><t t-set="style" t-valuef="{style}"/>{extra}</t>'


def meta_json(idx_list):
    """Per product curated meta the cards use when present: cut out image, kitchen badge, brand and size."""
    out = {}
    for i in idx_list:
        p = PRODS[i]
        out[p['tid']] = ['', p['kit'], p['kcls'], ' · '.join(x for x in (p['brand'], p['size']) if x), p['kg']]
    return out


def to_xml(soup_or_html):
    """HTML fragment -> XML string usable inside an Odoo QWeb arch."""
    s = str(soup_or_html)
    frags = lhtml.fragments_fromstring(s)
    parts = []
    for f in frags:
        if isinstance(f, str):
            parts.append(xml_escape(f))
        else:
            fix_bool_attrs(f)
            parts.append(etree.tostring(f, method='xml', encoding='unicode'))
    return ''.join(parts)


def fix_bool_attrs(el):
    for e in el.iter():
        if not isinstance(e.tag, str):
            continue
        for k, v in list(e.attrib.items()):
            if v is None:
                e.attrib[k] = k


def xml_escape(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


# ---------------------------------------------------------------- QWeb placeholders
# BeautifulSoup cannot hold QWeb, so we drop markers and swap them after serialisation.
MARKERS = {}
ASSET_V = ''


def marker(soup, qweb):
    k = f'MTQWEB{len(MARKERS)}X'
    MARKERS[k] = qweb
    return soup.new_tag('mtq', attrs={'k': k})


def unmark(xml):
    return re.sub(r'<mtq k="(MTQWEB\d+X)"\s*/>|<mtq k="(MTQWEB\d+X)"></mtq>', lambda m: MARKERS[m.group(1) or m.group(2)], xml)


def tids_of(idx_list):
    return '[' + ','.join(str(PRODS[i]['tid']) for i in idx_list) + ']'


# ---------------------------------------------------------------- home
def build_home():
    s = BeautifulSoup(D['home'], 'html.parser')
    for sel in ('.recent3', '.news3', '.marquee'):
        for e in s.select(sel):
            e.decompose()
    # hero ticket text is filled by JS
    for t in s.select('.t-day, .t-cut'):
        t.clear()
    # product pictures in the hero floaters and the big cart come from the products in Odoo
    for a in s.select('.floaters .pcardh[data-pid]'):
        im = a.find('img')
        if im is not None:
            im['src'] = prod_img(int(a['data-pid']))
            im['loading'] = 'lazy'
    ai = dict(re.findall(r"\['([^']+)', (\d+)\]", re.search(r'const AI = \[(.*?)\];', open(os.path.join(REPO, 'src/app.js')).read()).group(1)))
    for a in s.select('#cartItems .bc-it'):
        im = a.find('img')
        if im is not None and a.get('data-cat') in ai:
            im['src'] = prod_img(int(ai[a['data-cat']]))
    # hero floaters: prices come from Odoo on the product page, so the floaters show the brand only
    for b in s.select('.floaters .pcardh b'):
        b.decompose()
    # aisle chips: drop the demo counts
    for sm in s.select('#aisleChips small'):
        sm.decompose()
    # popular picks: tabs + live panels
    row = s.select_one('#pickRow')
    row.clear()
    del row['id']
    row['class'] = ['prow', 'mt-tabpanel']
    picks = DATA['picks']
    panels = []
    for name in ('staples', 'spice', 'drinks'):
        idx = picks[name]
        panels.append(f'<div class="prow" data-panel="{name}"{"" if name == "staples" else " hidden=\"hidden\""}>' +
                      qweb_cards('p', tids_of(idx), 'pt', f'<t t-set="meta" t-value="{json.dumps(meta_json(idx)).replace(chr(34), "&quot;")}"/>') + '</div>')
    panels.append('<div class="prow" data-panel="under2" hidden="hidden">' + f'<t t-call="{MOD}.cards"><t t-set="under" t-value="2"/><t t-set="style" t-valuef="pt"/></t></div>')
    row.replace_with(marker(s, '<div class="mt-panels">' + ''.join(panels) + '</div>'))
    # bulk list: live
    bl = s.select_one('#bulkList')
    bidx = [i for i, p in enumerate(PRODS) if p['kg'] and p['kg'] >= 5][:4]
    bl.replace_with(marker(s, '<div class="bulk-list">' + qweb_cards('p', tids_of(bidx), 'bk', f'<t t-set="meta" t-value="{json.dumps(meta_json(bidx)).replace(chr(34), "&quot;")}"/>') + '</div>'))
    # recipes teaser: all 12 cards, JS filters by kitchen
    grid = s.select_one('#rcpGrid')
    grid.clear()
    allg = BeautifulSoup(D['recipes'], 'html.parser').select_one('#rcpAll')
    for a in allg.select('.rcard'):
        a['data-k'] = recipe_kit(a['data-rid'])
        if a['data-k'] != 'African':
            a['hidden'] = 'hidden'
    for c in list(allg.children):
        grid.append(c)
    clean(s)
    return s


# ---------------------------------------------------------------- recipes
def recipe_kit(rid):
    return next(r['k'] for r in RECIPES if r['id'] == rid)


def build_recipes():
    s = BeautifulSoup(D['recipes'], 'html.parser')
    for a in s.select('#rcpAll .rcard'):
        a['data-k'] = recipe_kit(a['data-rid'])
    clean(s)
    return s


def build_recipe(rid):
    s = BeautifulSoup(D['recipe'][rid], 'html.parser')
    r = next(r for r in RECIPES if r['id'] == rid)
    idx = r['prods']
    meta = json.dumps(meta_json(idx)).replace('"', '&quot;')
    s.select_one('#rProds').replace_with(marker(s, '<div class="rprods">' + qweb_cards('p', tids_of(idx), 'rprod', f'<t t-set="meta" t-value="{meta}"/>') + '</div>'))
    s.select_one('#rBuy').replace_with(marker(s, f'<t t-call="{MOD}.addall"><t t-set="tids" t-value="{tids_of(idx)}"/></t>'))
    for e in s.select('[id]'):
        if e['id'].startswith('r'):
            del e['id']
    clean(s)
    return s


# ---------------------------------------------------------------- other pages
def build_simple(key):
    s = BeautifulSoup(D[key], 'html.parser')
    clean(s)
    return s


def build_footer():
    s = BeautifulSoup(D['footer'], 'html.parser')
    logo = s.select_one('.ftlogo img')
    logo['src'] = '/web/image/website/1/logo'
    del logo['width'], logo['height']
    # kitchen links removed at the owner's request (28 Dec 2026)
    for a in s.select('a[data-kitchen]'):
        a.decompose()
    # links that exist on the live Odoo site
    cols = s.select('.ft3-top > div')
    for a in s.select('a'):
        if a.get('href') == '#terms' and 'Complaints' in a.get_text():
            a['href'] = '/delivery-conditions'
    bot = s.select_one('.ft3-bot')
    bot.decompose()
    clean(s)
    for a in s.select('a'):
        if a.get_text().strip() == 'Saved items':
            a.decompose()
    help_col = cols[-1]
    extra = s.new_tag('a', href='/legal-information'); extra.string = 'Legal information'
    s.select('.ft3-top > div')[-1].append(extra)
    store = s.new_tag('a', href='/our-store'); store.string = 'Our store'
    s.select('.ft3-top > div')[-1].insert(0, store)
    for a in s.select('a'):
        if a.get_text().strip() == 'Complaints and returns':
            a['href'] = '/terms-conditions#t8'
    return s


def build_util():
    return ('<div class="mt mt-util"><div class="util"><div class="wrap util-in">'
            '<span class="util-l"><span class="dot"></span><b>Delivery Monday to Saturday</b><span class="sep">·</span>Pay on delivery'
            '<span class="sep hide-s">·</span><span class="hide-s">Free delivery in Remich from 25 €</span></span>'
            '<span class="util-r"><span id="openToday"></span><span class="sep">·</span><a href="/delivery">Delivery</a><span class="sep">·</span><a href="/contact-us">Help</a>'
            '<t t-if="len(frontend_languages) &gt; 1"><span class="sep">·</span><span class="langsw" role="group" aria-label="Language"><t t-foreach="frontend_languages.values()" t-as="lg"><a class="js_change_lang" t-att-href="url_localized(lang_code=lg.code, prefetch_langs=True, force_default_lang=True)" t-att-data-url_code="lg.url_code" t-att-aria-pressed="\'true\' if lg.code == lang else \'false\'" t-out="lg.url_code.split(\'_\')[0].upper()"></a></t></span></t></span>'
            '</div></div></div>')


def build_catnav():
    s = BeautifulSoup(D['header'], 'html.parser').select_one('nav.catnav')
    btn = s.select_one('#allBtn')
    if btn:
        a = s.new_tag('a', href='/shop')
        a['class'] = ['allbtn']
        a.append(BeautifulSoup(btn.decode_contents(), 'html.parser'))
        btn.replace_with(a)
    for a in s.select('a'):
        map_link(a)
    for e in s.select('[id]'):
        del e['id']
    # department links as the shop owner set them in the Odoo editor (24 Dec 2026)
    links = [('/shop/category/spices-seasoning-3', 'Spices', ''), ('/shop/category/rice-pasta-noodles-10', 'Rice', ''), ('/shop/category/gari-14', 'Gari & fufu', ''),
             ('/shop/category/sauce-31', 'Sauces', ''), ('/shop/category/drinks-5', 'Drinks', ''), ('/shop/category/beans-19', 'Beans', ''),
             ('/shop/category/hair-beauty-health-7', 'Hair & beauty', ''), ('/shop/category/flour-grains-6', 'Flour & Grains', ''), ('/shop/category/fresh-1', 'Fresh', 'hot'), ('/recipes', 'Recipes', 'rlink')]
    vr = s.select_one('.vr'); kit = s.select_one('.kitnav')
    if kit: kit.decompose()  # 'Shop by kitchen' links removed at the owner's request (28 Dec 2026)
    for a in [a for a in s.select('a') if a.parent is not None and 'allbtn' not in (a.get('class') or []) and not a.find_parent(class_='kitnav')]:
        a.decompose()
    for href, label, cls in reversed(links):
        a = s.new_tag('a', href=href); a.string = label
        if cls: a['class'] = [cls]
        vr.insert_after(a)
    return '<div class="mt mt-catnav">' + str(clean(BeautifulSoup(str(s), 'html.parser'))) + '</div>'


# ---------------------------------------------------------------- write module
def page_xml(xmlid, name, url, body_xml, wrap_class, meta_desc=''):
    view = (f'<template id="{xmlid}" name="{name}">\n'
            f'<t t-call="website.layout">\n'
            f'<t t-set="pageName" t-valuef="{xmlid}"/>\n'
            f'<div id="wrap" class="mt {wrap_class}">\n{body_xml}\n</div>\n</t>\n</template>\n')
    page = (f'<record id="{xmlid}_page" model="website.page">\n'
            f'  <field name="url">{url}</field>\n  <field name="is_published">True</field>\n'
            f'  <field name="view_id" ref="{xmlid}"/>\n  <field name="track">True</field>\n'
            f'  <field name="website_meta_description">{xml_escape(meta_desc)}</field>\n</record>\n')
    return view, page


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(f'{OUT}/views'); os.makedirs(f'{OUT}/data'); os.makedirs(f'{OUT}/static/media', exist_ok=True)
    for f in os.listdir(f'{REPO}/media'):
        shutil.copy(f'{REPO}/media/{f}', f'{OUT}/static/media/{f}')

    views, pages = [], []
    home = unmark(to_xml(build_home()))
    v, p = page_xml(f'page_home', 'Marché Tropical home', '/welcome', home, 'mt-home',
                    'African, Caribbean and Asian groceries from our shop in Remich, delivered across Luxembourg.')
    views.append(v); pages.append(p)
    rec = unmark(to_xml(build_recipes()))
    v, p = page_xml('page_recipes', 'Recipes', '/recipes', rec, 'mt-recipes', 'Recipes from our African, Caribbean and Asian kitchens, with the ingredients from our shelves.')
    views.append(v); pages.append(p)
    for r in RECIPES:
        body = unmark(to_xml(build_recipe(r['id'])))
        v, p = page_xml(f"page_recipe_{r['id']}", f"Recipe: {r['en']['n']}", f"/recipes/{r['id']}", body, 'mt-recipe', r['en']['d'])
        views.append(v); pages.append(p)
    for key, url, title, desc in (('delivery', '/delivery', 'Delivery', 'Delivery zones, fees and times for Marché Tropical.'),):
        body = unmark(to_xml(build_simple(key)))
        v, p = page_xml(f'page_{key}', title, url, body, f'mt-{key}', desc)
        views.append(v); pages.append(p)

    # Bodies shared by the redesigned versions of the shop's existing pages
    CONTENT = os.path.join(HERE, 'src_mod', 'content')
    bodies = {
        'about': unmark(to_xml(build_simple('about'))),
        'delivery': unmark(to_xml(build_simple('delivery'))),
        'contact': to_xml(BeautifulSoup(open(os.path.join(CONTENT, 'contact.html')).read(), 'html.parser')),
        'terms': to_xml(BeautifulSoup(open(os.path.join(CONTENT, 'terms.html')).read(), 'html.parser')),
        'legal': to_xml(BeautifulSoup(open(os.path.join(CONTENT, 'legal.html')).read(), 'html.parser')),
    }
    pk = DATA['picks']
    allidx = list(dict.fromkeys(pk['staples'] + pk['spice'] + pk['drinks']))
    bodies['products'] = ('<section class="wrap mt-products"><p class="eyebrow">Our shelves</p><h1>All products</h1>'
        '<p class="lead muted">Over 850 African, Caribbean and Asian groceries, from rice sacks and gari to spices, sauces, drinks and hair care. Here are some favourites.</p>'
        '<div class="prow mt-grid">' + qweb_cards('p', tids_of(allidx), 'pt', f'<t t-set="meta" t-value="{json.dumps(meta_json(allidx)).replace(chr(34), "&quot;")}"/>') + '</div>'
        '<p class="mt-cta"><a class="btn y lg" href="/shop">Browse the full shop</a></p></section>')
    btpl = ''.join(f'<template id="body_{k}" name="Marché Tropical: {k} content">\n{v}\n</template>\n' for k, v in bodies.items())
    open(f'{OUT}/views/bodies.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<odoo>\n' + btpl + '</odoo>\n')
    # The shop's existing pages keep their address and record; the module swaps their content for the redesign.
    ovr = [('/our-store', 'about'), ('/about-us', 'about'), ('/contact-us', 'contact'), ('/contactus', 'contact'),
           ('/delivery-conditions', 'delivery'), ('/terms-conditions', 'terms'), ('/legal-information', 'legal'), ('/products', 'products')]
    orec = ''
    for url, body in ovr:
        rid = 'ovr_' + re.sub(r'[^a-z]+', '_', url.strip('/'))
        orec += (f'<record id="{rid}" model="ir.ui.view">\n  <field name="name">Marché Tropical: {url} redesigned</field>\n  <field name="type">qweb</field>\n'
                 f'  <field name="priority">99</field>\n  <field name="inherit_id" search="[(\'page_ids.url\', \'=\', \'{url}\')]"/>\n'
                 f'  <field name="arch" type="xml"><data><xpath expr="//*[@id=\'wrap\']" position="replace"><div id="wrap" class="mt mt-{body}"><t t-call="{MOD}.body_{body}"/></div></xpath></data></field>\n</record>\n')
    open(f'{OUT}/views/overrides.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<odoo>\n' + orec + '</odoo>\n')
    open(f'{OUT}/views/pages.xml', 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<odoo>\n' + '\n'.join(views) + '\n' + '\n'.join(pages) + '\n</odoo>\n')

    layout = f'''<?xml version="1.0" encoding="utf-8"?>
<odoo>
<template id="mt_head" inherit_id="website.layout" name="Marché Tropical: fonts" priority="90">
  <xpath expr="//head/meta[last()]" position="after">
    <link rel="preconnect" href="https://fonts.googleapis.com"/>
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin=""/>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&amp;family=Inter:wght@400;500;600;700;800&amp;display=swap"/>
    <link rel="stylesheet" href="/{MOD}/static/src/css/mt.css?v=__ASSET_V__"/>
    <script src="/{MOD}/static/src/js/mt.js?v=__ASSET_V__" defer="defer"></script>
  </xpath>
</template>
<template id="mt_util" inherit_id="website.layout" name="Marché Tropical: delivery bar and departments" priority="90">
  <xpath expr="//header" position="before">{to_xml(build_util())}</xpath>
  <xpath expr="//header" position="inside">{open(os.path.join(HERE, 'src_mod', 'content', 'header.xml')).read()}{to_xml(build_catnav())}</xpath>
</template>
<template id="mt_footer" inherit_id="website.layout" name="Marché Tropical: footer" priority="99">
  <xpath expr="//div[@id='footer']" position="replace">
    <div id="footer" class="mt mt-footer" t-if="not no_footer">{open(os.path.join(HERE, 'src_mod', 'content', 'footer.xml')).read()}</div>
  </xpath>
</template>
</odoo>
'''
    open(f'{OUT}/views/layout.xml', 'w').write(layout)
    # components, assets, data, manifest
    SRC = os.path.join(HERE, 'src_mod')
    shutil.copy(f'{SRC}/views/components.xml', f'{OUT}/views/components.xml')
    shop = open(f'{SRC}/views/shop.xml').read().replace('t-value="MT_META"', 't-value="' + __import__('html').escape(json.dumps(meta_json(range(len(PRODS)))), quote=True) + '"')
    open(f'{OUT}/views/shop.xml', 'w').write(shop)
    os.makedirs(f'{OUT}/static/src/js', exist_ok=True); os.makedirs(f'{OUT}/static/src/scss', exist_ok=True)
    js = open(f'{SRC}/static/src/js/mt.js').read().replace('__ZONES__', json.dumps(DATA['zones']))
    open(f'{OUT}/static/src/js/mt.js', 'w').write(js)
    shutil.copy(f'{SRC}/static/src/scss/mt_odoo.scss', f'{OUT}/static/src/scss/mt_odoo.scss')
    css = ''.join(open(f'{REPO}/src/{f}').read() + '\n' for f in ('base.css', 'theme.css', 'motion.css'))
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    css = re.sub(r'(?m)^(\s*):root\b', r'\1&', css)
    css = re.sub(r'(?m)^(\s*)html, body \{', r'\1& {', css)
    css = re.sub(r'(?m)^(\s*)body \{', r'\1& {', css)
    css = css.replace('url(media/', f'url({STATIC}/media/')
    # libsass would evaluate CSS min()/max() itself: capitalised names pass through to the browser unchanged
    css = re.sub(r'\bmax\(', 'Max(', css)
    css = re.sub(r'\bmin\(', 'Min(', css)
    css = re.sub(r'\bclamp\(([^()]*)\)', lambda m: '#{"clamp(' + m.group(1) + ')"}', css)
    open(f'{OUT}/static/src/scss/mt_sections.scss', 'w').write('// The redesign\'s styles, scoped to .mt so Odoo\'s own pages keep theirs.\n.mt {\n' + css + '\n}\n')
    # Precompile to plain CSS and load it with a versioned link: re-importing the module then always refreshes browsers' copies.
    import sass
    scss = open(f'{OUT}/static/src/scss/mt_sections.scss').read() + '\n' + open(f'{OUT}/static/src/scss/mt_odoo.scss').read()
    compiled = sass.compile(string=scss, output_style='compressed')
    os.makedirs(f'{OUT}/static/src/css', exist_ok=True)
    open(f'{OUT}/static/src/css/mt.css', 'w').write(compiled)
    global ASSET_V
    ASSET_V = hashlib.sha1((compiled + js).encode()).hexdigest()[:10]
    os.makedirs(f'{OUT}/static/description', exist_ok=True)
    shutil.copy(os.path.join(REPO, 'assets/logo.png'), f'{OUT}/static/description/icon.png')
    data = f'''<?xml version="1.0" encoding="utf-8"?>
<odoo>
  <record id="menu_recipes" model="website.menu">
    <field name="name">Recipes</field>
    <field name="url">/recipes</field>
    <field name="website_id" ref="website.default_website"/>
    <field name="parent_id" search="[('website_id', '=', ref('website.default_website')), ('parent_id', '=', False)]"/>
    <field name="sequence">25</field>
  </record>
  <record id="menu_delivery" model="website.menu">
    <field name="name">Delivery</field>
    <field name="url">/delivery</field>
    <field name="website_id" ref="website.default_website"/>
    <field name="parent_id" search="[('website_id', '=', ref('website.default_website')), ('parent_id', '=', False)]"/>
    <field name="sequence">26</field>
  </record>
  <record id="website.default_website" model="website">
    <field name="homepage_url">/welcome</field>
  </record>
</odoo>
'''
    open(f'{OUT}/data/website_data.xml', 'w').write(data)
    manifest = {
        'name': 'Marché Tropical Website',
        'version': '19.0.1.5.0',
        'category': 'Website',
        'summary': 'The Marché Tropical redesign: homepage, recipes, delivery page and brand styling for the shop',
        'author': 'DubemtheDsgnr',
        'license': 'LGPL-3',
        'depends': ['website_sale'],
        'data': ['views/components.xml', 'views/shop.xml', 'views/layout.xml', 'views/pages.xml', 'views/bodies.xml', 'views/overrides.xml', 'data/website_data.xml'],
        'installable': True,
        'application': False,
    }
    open(f'{OUT}/__manifest__.py', 'w').write(repr(manifest).replace(", '", ",\n    '") + '\n')
    os.makedirs(f'{OUT}/i18n', exist_ok=True)
    for code in ('fr', 'de'):
        if os.path.exists(os.path.join(HERE, f'{code}.po')):
            shutil.copy(os.path.join(HERE, f'{code}.po'), f'{OUT}/i18n/{code}.po')
    lp = f'{OUT}/views/layout.xml'; lx = open(lp).read(); open(lp, 'w').write(lx.replace('__ASSET_V__', ASSET_V))
    # the shop's original photos, uploaded in the Odoo editor (778x519); the files in src_mod are fallbacks cut from a screenshot
    OWN_PHOTO = {'jollof': '/web/image/27110-fad11567/Jollof%20Rice.jpg', 'attieke': '/web/image/27111-3ad0882b/Attiek.jpg', 'pouletdg': '/web/image/27112-189dc970/Poulet%20DG.jpg'}
    # the shop's own dish photos replace the stock photos for these recipes, everywhere they appear
    own = sorted(f[:-4] for f in os.listdir(f'{SRC}/static/img/recipes') if f.endswith('.jpg'))
    os.makedirs(f'{OUT}/static/img/recipes', exist_ok=True)
    phmap = {r['ph']: r['id'] for r in RECIPES if r['id'] in own}
    for rid in own:
        shutil.copy(f'{SRC}/static/img/recipes/{rid}.jpg', f'{OUT}/static/img/recipes/{rid}.jpg')
    for fn in os.listdir(f'{OUT}/views'):
        fp = f'{OUT}/views/{fn}'; x = open(fp).read()
        x = re.sub(r'https://images\.unsplash\.com/photo-([0-9a-f-]+)\?[^"\s]*', lambda m: OWN_PHOTO.get(phmap[m.group(1)], f'{STATIC}/img/recipes/{phmap[m.group(1)]}.jpg?v={ASSET_V}') if m.group(1) in phmap else m.group(0), x)
        open(fp, 'w').write(x)
    print('pages', len(pages), 'imgs', len(written_imgs))


if __name__ == '__main__':
    main()
