const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto('file://' + require('path').resolve(__dirname, '../../index.html')); await p.waitForFunction(() => typeof drawCheckout === 'function');
  await p.evaluate(() => { localStorage.clear(); });
  const out = {};
  const grab = async r => { await p.evaluate(r => location.hash = r, r); await p.waitForTimeout(600); return p.evaluate(r => { const s = document.querySelector(`.route[data-route="${r.split('/')[0]}"]`); s.querySelectorAll('.rv,.rv-zoom').forEach(e => e.classList.remove('in')); return s.innerHTML; }, r); };
  out.home = await grab('home'); out.recipes = await grab('recipes'); out.delivery = await grab('delivery'); out.about = await grab('about'); out.terms = await grab('terms');
  out.recipe = {};
  for (const id of await p.evaluate(() => RECIPES.map(r => r.id))) { await p.evaluate(id => { curR = RECIPES.find(r => r.id === id); location.hash = 'home'; }, id); await p.waitForTimeout(200); out.recipe[id] = await grab('recipe'); }
  out.footer = await p.evaluate(() => document.querySelector('footer.ft3').outerHTML);
  out.header = await p.evaluate(() => document.querySelector('header#top').outerHTML);
  out.data = await p.evaluate(() => ({ prods: P.map(p => ({ tid: p.tid, name: p.name, brand: p.brand, img: p.img || '', kit: kitchenOf(p), kcls: KCLS[kitchenOf(p)] || '', size: sizeOf(p) || '', kg: kg(p) || 0 })), picks: PICKS, IMG: IMG, recipes: RECIPES, areas: AREAS, zones: ZONES, tids: P.map(p => p.tid), names: P.map(p => p.name), dict: DICT, tpl: TPL }));
  fs.writeFileSync(require('path').join(__dirname, 'export.json'), JSON.stringify(out)); console.log(Object.keys(out), Object.keys(out.recipe).length, out.home.length);
  await b.close();
})();
