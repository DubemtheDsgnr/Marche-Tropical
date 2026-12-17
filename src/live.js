/* Live catalogue: on the published site (Vercel), products, prices and stock come from Odoo through /api/products.
   Anywhere else (a preview, offline), the bundled list below is used as it is. */
const SHOP_IDS = [262,256,255,254,253,252,251,250,248,244,242,240,239,238,237,236,235,234,233,225,223,222,217,215,213,212,211,209,208,196,189,188,184,181,179,178,177,176,175,174,173,171,168,164,163,162,161,160,159,157,156,154,153,148,143,130,129,128,127,124,123,122,121,120,117,116,115,113,112,110,109,107,106,105,104,102,100,95,94,93];
let LIVE = false;
const ODOO_IMG = 'https://jubo-service-de-mediation-et-consultance-jsmc.odoo.com/web/image/product.template/';
const CAT_RULES = [
  ['Hair, Beauty & Health', /cheveu|hair|beaut|sant[ée]|health|cosm|soin|savon|soap|cr[èe]me|lotion|perruque|wig|m[èe]che|body|skin|peau/i],
  ['Coconut Milk', /coco/i],
  ['Gari & Fufu', /gari|fufu|foufou|atti[ée]k|manioc|cassava|yam|igname|plantain flour/i],
  ['Rice, Pasta & Noodles', /\briz\b|rice|p[âa]tes?\b|pasta|spaghetti|noodle|nouille|couscous/i],
  ['Beans', /haricot|bean|ni[ée]b[ée]|lentil|pois\b|peas/i],
  ['Flour & Grains', /farine|flour|grain|semoule|semolina|ma[ïi]s|millet|mil\b|oat|avoine/i],
  ['Sauces & Marinades', /sauce|marinad|ketchup|ketjap/i],
  ['Tea & Coffee', /\bth[ée]\b|\btea\b|caf[ée]|coffee|infusion/i],
  ['Drinks', /boisson|drink|\bjus\b|juice|soda|malt|bi[èe]re|beer|water|eau\b|sirop|syrup/i],
  ['Sweets & Snacks', /snack|biscuit|bonbon|sweet|chips|confiser|chocolat|candy|cookie|g[âa]teau/i],
  ['Canned', /conserve|canned|bo[îi]te|tin\b|can\b/i],
  ['Dried Herbs', /herbe|herb|feuille|leaf|leaves|bitter/i],
  ['Spices & Seasoning', /[ée]pice|spice|season|assaison|condiment|bouillon|cube|pepper|piment|curry|poivre|sel\b|salt|ginger|gingembre|garlic|ail\b/i]
];
const catFor = (cats, name) => { for (const s of [cats.join(' '), name]) for (const [c, re] of CAT_RULES) if (re.test(s)) return c; return 'Other'; };
const SHAPE = { 'Drinks': 'can', 'Rice, Pasta & Noodles': 'bag', 'Gari & Fufu': 'bag', 'Flour & Grains': 'bag', 'Beans': 'bag', 'Hair, Beauty & Health': 'lotion', 'Spices & Seasoning': 'shaker', 'Dried Herbs': 'shaker', 'Sauces & Marinades': 'bottle', 'Canned': 'can', 'Coconut Milk': 'can', 'Tea & Coffee': 'box', 'Sweets & Snacks': 'bag', 'Other': 'box' };
function applyLive(d) {
  const img = d.imgBase || ODOO_IMG, by = new Map(d.products.map(x => [x.tid, x]));
  PRODUCTS.forEach((p, i) => {
    const tid = SHOP_IDS[i], x = by.get(tid);
    p.tid = tid; p.real = img + tid + '/image_512';
    if (x) { p.price = x.price; p.qty = x.qty; p.na = !x.avail; by.delete(tid); } else { p.na = true; p.gone = true; }
  });
  [...by.values()].sort((a, b) => a.tid - b.tid).forEach(x => {
    const cat = catFor(x.cats || [], x.name);
    PRODUCTS.push({ id: PRODUCTS.length, tid: x.tid, cat, name: x.name, price: x.price, qty: x.qty, na: !x.avail, shape: SHAPE[cat] || 'box', brand: '', img: null, real: img + x.tid + '/image_512' });
  });
  LIVE = true;
}
/* Keep a cart across catalogue changes: it is also saved by Odoo product id and mapped back to list positions. */
function remapCart() {
  try {
    const t = JSON.parse(localStorage.getItem('mt3-cart-t') || 'null'); if (!t) return;
    const pos = new Map(PRODUCTS.map((p, i) => [p.tid, i])), c = {};
    Object.keys(t).forEach(tid => { const i = pos.get(+tid); if (i != null) c[i] = t[tid]; });
    localStorage.setItem('mt3-cart', JSON.stringify(c));
  } catch (e) {}
}
(async function boot() {
  try {
    if (/^https?:/.test(location.protocol)) {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 5000);
      const r = await fetch('/api/products', { signal: ac.signal, headers: { accept: 'application/json' } });
      clearTimeout(to);
      if (r.ok && /json/.test(r.headers.get('content-type') || '')) { const d = await r.json(); if (d && d.ok && Array.isArray(d.products) && d.products.length) applyLive(d); }
    }
  } catch (e) {}
  if (!LIVE) PRODUCTS.forEach((p, i) => { p.tid = SHOP_IDS[i]; p.real = ODOO_IMG + SHOP_IDS[i] + '/image_512'; });
  else remapCart();
  document.documentElement.classList.toggle('live', LIVE);
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
  const s = document.createElement('script'); s.textContent = document.getElementById('app-src').textContent; document.body.appendChild(s);
})();
