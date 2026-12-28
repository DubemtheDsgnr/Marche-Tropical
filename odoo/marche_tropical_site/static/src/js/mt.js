document.documentElement.classList.add('mt-js');
/* Marché Tropical site behaviour on Odoo: slider, reveals, recipe and product tabs, videos,
   delivery zone checker, next delivery and opening hours, and add to cart through Odoo's /shop/cart/add. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LANG = ((document.documentElement.lang || 'en').slice(0, 2));
  const L = LANG === 'fr' ? 1 : LANG === 'de' ? 2 : 0;
  const LOC = ['en-GB', 'fr-LU', 'de-LU'][L];
  const S = {
    winEve: ['20:00 to 22:00', '20h00 à 22h00', '20:00 bis 22:00 Uhr'],
    winSat: ['11:00 to 20:00', '11h00 à 20h00', '11:00 bis 20:00 Uhr'],
    today: ['Today', "Aujourd'hui", 'Heute'],
    tomorrow: ['Tomorrow', 'Demain', 'Morgen'],
    anytime: ['Order anytime', 'Commandez à tout moment', 'Jederzeit bestellen'],
    open: ['Open today {h}', "Ouvert aujourd'hui {h}", 'Heute geöffnet {h}'],
    closed: ['Closed today', "Fermé aujourd'hui", 'Heute geschlossen'],
    isIn: ['{area} is in {zone}', '{area} est en {zone}', '{area} liegt in {zone}'],
    min: ['Minimum order', 'Commande minimum', 'Mindestbestellwert'],
    fee: ['Delivery fee', 'Frais de livraison', 'Liefergebühr'],
    free: ['Free delivery from', 'Livraison offerte dès', 'Gratis Lieferung ab'],
    next: ['Next delivery', 'Prochaine livraison', 'Nächste Lieferung'],
    all: ['We deliver to all of Luxembourg, plus Perl (Germany) and Sierck les Bains (France).', "Nous livrons dans tout le Luxembourg, ainsi qu'à Perl (Allemagne) et Sierck les Bains (France).", 'Wir liefern in ganz Luxemburg sowie nach Perl (Deutschland) und Sierck les Bains (Frankreich).'],
    nomatch: ['We could not match that postcode automatically. Please choose your area.', "Nous n'avons pas reconnu ce code postal. Choisissez votre zone.", 'Diese Postleitzahl konnten wir nicht zuordnen. Bitte wählen Sie Ihr Gebiet.'],
    added: ['Added to cart', 'Ajouté au panier', 'In den Warenkorb gelegt'],
    add: ['Add', 'Ajouter', 'Hinzufügen'],
    saved: ['Saved for later', 'Enregistré pour plus tard', 'Für später gespeichert'],
    seeSaved: ['See saved', 'Voir', 'Ansehen'],
    searching: ['Searching…', 'Recherche…', 'Suche…'],
    searchFail: ['Search is not available right now. Press Search to see results.', 'La recherche est indisponible. Appuyez sur Rechercher.', 'Die Suche ist gerade nicht verfügbar. Drücken Sie Suchen.'],
    showingFor: ['Showing results for', 'Résultats pour', 'Ergebnisse für'],
    noResults: ['No products found for', 'Aucun produit pour', 'Keine Produkte für'],
    seeAll: ['See all {n} results', 'Voir les {n} résultats', 'Alle {n} Ergebnisse ansehen'],
    addedN: ['{n} products added to cart', '{n} produits ajoutés au panier', '{n} Produkte in den Warenkorb gelegt'],
    goCart: ['View cart', 'Voir le panier', 'Zum Warenkorb'],
    soldOut: ['Sorry, this product just sold out.', "Désolés, ce produit vient d'être épuisé.", 'Leider ist dieses Produkt gerade ausverkauft.'],
    someSold: ['some items are sold out', 'certains articles sont épuisés', 'einige Artikel sind ausverkauft'],
    outOfStock: ['Out of stock', 'Rupture de stock', 'Ausverkauft'],
    fail: ['Sorry, that could not be added. Please try again.', "Désolés, l'ajout a échoué. Réessayez.", 'Leider hat das nicht geklappt. Bitte erneut versuchen.'],
    shopK: ['Shop the {k} kitchen', 'La cuisine {k} en rayon', 'Die {k} Küche im Shop'],
    kit: { African: ['African', 'africaine', 'afrikanische'], Caribbean: ['Caribbean', 'caribéenne', 'karibische'], Asian: ['Asian', 'asiatique', 'asiatische'] }
  };
  const T = (k, v = {}) => (S[k][L] || S[k][0]).replace(/\{(\w+)\}/g, (_, x) => v[x] != null ? v[x] : '');
  const eur = n => n.toLocaleString(LOC, { style: 'currency', currency: 'EUR' });
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- delivery days: Mon to Fri 20:00 to 22:00, Sat 11:00 to 20:00, no Sunday ---------- */
  function nextSlot() {
    const now = new Date(), d = new Date(now); d.setHours(0, 0, 0, 0);
    for (let i = 0; i < 14; i++) {
      const day = new Date(d); day.setDate(d.getDate() + i); const dow = day.getDay(); if (dow === 0) continue;
      const last = new Date(day); last.setHours(dow === 6 ? 20 : 22, 0, 0, 0);
      if (now < last) return { date: day, sat: dow === 6, i };
    }
  }
  const SLOT = nextSlot();
  const dayName = s => s.i === 0 ? T('today') : s.i === 1 ? T('tomorrow') : cap(s.date.toLocaleDateString(LOC, { weekday: 'long' }));
  const shortDay = s => cap(s.date.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' }));
  function fillDelivery() {
    $$('.t-day').forEach(e => e.textContent = dayName(SLOT));
    $$('.t-cut').forEach(e => e.textContent = `${T(SLOT.sat ? 'winSat' : 'winEve')} · ${T('anytime')}`);
    const H = [null, '14:00', '14:00', '10:00', '10:00', '10:00', '10:00'][new Date().getDay()];
    const o = $('#openToday'); if (o) o.textContent = H ? T('open', { h: `${H} ${['to', 'à', 'bis'][L]} 19:00` }) : T('closed');
    const di = (new Date().getDay() + 6) % 7; $$('.mt .hours tbody').forEach(tb => tb.rows[di] && tb.rows[di].classList.add('today'));
  }

  /* ---------- delivery zones ---------- */
  const ZONES = [{"id": "A", "name": "Zone A", "area": "Perl (Germany), postcode 66706", "min": 20, "fee": 4.5, "free": 30}, {"id": "B", "name": "Zone B", "area": "Sierck les Bains (France), postcode 57480", "min": 20, "fee": 5.5, "free": 35}, {"id": "1", "name": "Zone 1", "area": "Canton of Remich, postcodes 5500 to 5599", "min": 20, "fee": 3.5, "free": 25}, {"id": "2", "name": "Zone 2", "area": "Cantons of Luxembourg, Esch sur Alzette and Grevenmacher", "min": 25, "fee": 8.5, "free": 50}, {"id": "3", "name": "Zone 3", "area": "Cantons of Echternach, Mersch and Capellen", "min": 40, "fee": 9.5, "free": 70}, {"id": "4", "name": "Zone 4", "area": "Cantons of Diekirch and Redange", "min": 60, "fee": 11.5, "free": 100}, {"id": "5", "name": "Zone 5", "area": "Cantons of Vianden and Wiltz", "min": 125, "fee": 13.5, "free": 130}, {"id": "6", "name": "Zone 6", "area": "Canton of Clervaux", "min": 165, "fee": 15.5, "free": 170}];
  const zoneOf = id => ZONES.find(z => z.id === id);
  function fromPostcode(v) { v = v.replace(/\D/g, ''); const n = +v; if (v === '66706') return ['Perl, Germany', 'A']; if (v === '57480') return ['Sierck les Bains, France', 'B']; if (v.length === 4 && n >= 5500 && n <= 5599) return ['Remich', '1']; if (v.length === 4 && n >= 1000 && n <= 2999) return ['Luxembourg', '2']; return null; }
  function zoneChecker() {
    const pc = $('#zcPc'), sel = $('#zcArea'), out = $('#zcOut'); if (!pc || !sel || !out) return;
    const show = (name, zid) => {
      const z = zoneOf(zid); if (!z) return;
      sel.value = `${name}|${zid}`;
      out.innerHTML = `<span class="zn"></span><div class="z"><small>${T('min')}</small><b>${eur(z.min)}</b></div><div class="z"><small>${T('fee')}</small><b>${eur(z.fee)}</b></div><div class="z hl"><small>${T('free')}</small><b>${eur(z.free)}</b></div><div class="z"><small>${T('next')}</small><b style="font-size:16px">${shortDay(SLOT)}</b></div>`;
      out.querySelector('.zn').textContent = T('isIn', { area: name, zone: z.name });
      try { localStorage.setItem('mt-area', JSON.stringify([name, zid])); } catch (e) {}
    };
    out.innerHTML = `<p class="muted small">${T('all')}</p>`;
    pc.addEventListener('input', () => { const r = fromPostcode(pc.value); if (r) show(...r); else if (pc.value.replace(/\D/g, '').length >= 4) out.innerHTML = `<p class="muted small">${T('nomatch')}</p>`; });
    sel.addEventListener('change', () => { if (sel.value) show(...sel.value.split('|')); });
    try { const a = JSON.parse(localStorage.getItem('mt-area') || 'null'); if (a) show(...a); } catch (e) {}
  }

  /* ---------- hero slider (always moving; pause button) ---------- */
  function slider() {
    const hero = $('.mt #hero'); if (!hero) return;
    const slides = $$('#hsStage .hs', hero), dots = $$('#hsDots .hs-dot', hero), DUR = 6500; let i = 0, timer = null, paused = false;
    hero.style.setProperty('--dur', DUR + 'ms');
    const editing = () => document.body.classList.contains('editor_enable') || !!document.querySelector('.o_editable');
    const schedule = () => { clearTimeout(timer); if (paused || editing()) return; timer = setTimeout(() => show(i + 1), DUR); };
    const show = n => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => { const on = k === i; s.classList.toggle('on', on); s.setAttribute('aria-hidden', String(!on)); s.querySelectorAll('a, button').forEach(x => x.tabIndex = on ? 0 : -1); });
      dots.forEach((d, k) => { d.classList.toggle('on', k === i); d.setAttribute('aria-current', String(k === i)); const b = d.querySelector('i'); if (b) b.replaceWith(b.cloneNode()); });
      schedule();
    };
    const pr = $('#hsPrev', hero), nx = $('#hsNext', hero), pa = $('#hsPause', hero);
    if (pr) pr.onclick = () => show(i - 1); if (nx) nx.onclick = () => show(i + 1);
    dots.forEach(d => d.onclick = () => show(+d.dataset.go));
    if (pa) pa.onclick = () => { paused = !paused; pa.setAttribute('aria-pressed', String(paused)); hero.classList.toggle('paused', paused); schedule(); };
    hero.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); });
    let x0 = null; const st = $('#hsStage', hero);
    st.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    st.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 45) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
    document.addEventListener('visibilitychange', () => document.hidden ? clearTimeout(timer) : schedule());
    show(0);
  }

  /* ---------- reveals, count up, videos ---------- */
  function motion() {
    const els = $$('.mt .rv, .mt .rv-zoom, .mt .bigcart');
    const count = box => { if (reduced()) return; box.querySelectorAll('[data-count]').forEach(el => { const to = +el.dataset.count, t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); };
    if (!('IntersectionObserver' in window) || document.hidden) { els.forEach(e => e.classList.add('in')); return; }
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
    els.forEach(e => io.observe(e));
    const facts = $('.mt .h3facts'); if (facts) { const fo = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { count(e.target); fo.disconnect(); } })); fo.observe(facts); }
    const vio = new IntersectionObserver(es => es.forEach(e => { const v = e.target; if (e.isIntersecting && !reduced()) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }), { threshold: .25 });
    $$('.mt .reel video').forEach(v => { v.muted = true; vio.observe(v); v.addEventListener('click', () => v.paused ? v.play() : v.pause()); });
  }

  /* ---------- tabs ---------- */
  function tabs() {
    const rt = $('#rcpTabs');
    if (rt) rt.addEventListener('click', e => {
      const b = e.target.closest('[data-rk]'); if (!b) return; const k = b.dataset.rk;
      $$('[data-rk]', rt).forEach(x => x.setAttribute('aria-selected', String(x === b)));
      $$('#rcpGrid .rcard').forEach(c => c.hidden = c.dataset.k !== k);
      const sk = $('#rcpShopK'); if (sk) { sk.firstChild.textContent = T('shopK', { k: S.kit[k][L] }) + ' '; sk.href = k === 'Asian' ? '/shop/category/asian-51' : '/shop'; }
    });
    const ra = $('#rcpAllTabs');
    if (ra) ra.addEventListener('click', e => {
      const b = e.target.closest('[data-rka]'); if (!b) return; const k = b.dataset.rka;
      $$('[data-rka]', ra).forEach(x => x.setAttribute('aria-selected', String(x === b)));
      $$('#rcpAll .rcard').forEach(c => c.hidden = !!k && c.dataset.k !== k);
    });
    const pt = $('#pickTabs');
    if (pt) pt.addEventListener('click', e => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      $$('[data-tab]', pt).forEach(x => x.setAttribute('aria-selected', String(x === b)));
      $$('.mt-panels [data-panel]').forEach(p => p.hidden = p.dataset.panel !== b.dataset.tab);
    });
  }

  /* ---------- cart ---------- */
  let toastT = null;
  function toast(html) {
    let t = $('#mtToast'); if (!t) { t = document.createElement('div'); t.id = 'mtToast'; t.className = 'mt mt-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = html; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200);
  }
  async function rpc(url, params) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: Date.now(), params }) });
    const j = await r.json(); if (j.error) throw new Error(j.error.data && j.error.data.message || 'error'); return j.result;
  }
  function setQty(q) {
    try { sessionStorage.setItem('website_sale_cart_quantity', q); } catch (e) {}
    $$('.my_cart_quantity').forEach(el => { el.textContent = q; el.classList.toggle('d-none', !q); });
    $$('li.o_wsale_my_cart').forEach(li => li.classList.remove('d-none'));
  }
  const add = (tid, vid) => rpc('/shop/cart/add', { product_template_id: +tid, product_id: +vid, quantity: 1 });
  function cart() {
    document.addEventListener('click', async e => {
      const b = e.target.closest('.mt button.add[data-vid]');
      const all = e.target.closest('.mt .mt-addall');
      if (!b && !all) return;
      e.preventDefault();
      const btn = b || all; if (btn.disabled) return; btn.disabled = true; btn.classList.add('busy');
      try {
        let res, n = 0, warn = '';
        const one = async (t, v) => { const r = await add(t, v); if (r && r.quantity) n++; else warn = (r && r.notification_info && r.notification_info.warning) || T('soldOut'); return r; };
        if (b) res = await one(b.dataset.tid, b.dataset.vid);
        else for (const it of all.dataset.items.split(';')) { const [t, v] = it.split(':'); res = await one(t, v); }
        if (res && res.cart_quantity != null) setQty(res.cart_quantity);
        const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const img = b && b.dataset.img ? `<img src="${esc(b.dataset.img)}" alt="">` : '';
        if (!n) { toast(`${img}<span>${esc(warn)}</span>`); if (b) { const o = document.createElement('span'); o.className = 'oos'; o.textContent = T('outOfStock'); b.replaceWith(o); } }
        else toast(`${img}<span>${n > 1 ? T('addedN', { n }) : T('added')}${warn ? ' · ' + esc(T('someSold')) : ''}</span><a href="/shop/cart">${T('goCart')}</a>`);
        if (n && b && res && res.quantity) b.replaceWith(stepper(b.dataset, res.quantity));
      } catch (err) { toast(`<span>${T('fail')}</span>`); }
      btn.disabled = false; btn.classList.remove('busy');
    });
  }

  /* ---------- quantity stepper on product cards (− n +) ---------- */
  const esc2 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function stepper(d, q) {
    const w = document.createElement('span'); w.className = 'stp'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Quantity in cart');
    w.dataset.tid = d.tid; w.dataset.vid = d.vid; if (d.name) w.dataset.name = d.name; if (d.img) w.dataset.img = d.img;
    w.innerHTML = `<button type="button" class="dec" aria-label="Remove one">−</button><span class="n">${q}</span><button type="button" class="inc" aria-label="Add one">+</button>`;
    return w;
  }
  function addBtn(d) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'add';
    b.dataset.tid = d.tid; b.dataset.vid = d.vid; if (d.name) b.dataset.name = d.name; if (d.img) b.dataset.img = d.img;
    b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' + T('add');
    return b;
  }
  function steppers() {
    document.addEventListener('click', async e => {
      const btn = e.target.closest('.mt .stp button'); if (!btn) return;
      e.preventDefault();
      const w = btn.closest('.stp'); if (w.classList.contains('busy')) return; w.classList.add('busy');
      const nEl = w.querySelector('.n'); const cur = +nEl.textContent || 0;
      try {
        if (btn.classList.contains('inc')) {
          const r = await add(w.dataset.tid, w.dataset.vid);
          if (r && r.quantity) { nEl.textContent = r.quantity; if (r.cart_quantity != null) setQty(r.cart_quantity); }
          else toast(`<span>${esc2((r && r.notification_info && r.notification_info.warning) || T('soldOut'))}</span>`);
        } else {
          const q = Math.max(0, cur - 1);
          const r = await rpc('/shop/cart/update', { line_id: 0, product_id: +w.dataset.vid, quantity: q });
          if (r && r.cart_quantity != null) setQty(r.cart_quantity);
          if (q === 0) { w.replaceWith(addBtn(w.dataset)); return; }
          nEl.textContent = q;
        }
      } catch (err) { toast(`<span>${T('fail')}</span>`); }
      w.classList.remove('busy');
    });
  }

  /* ---------- save for later (Odoo wishlist) ---------- */
  function hearts() {
    document.addEventListener('click', async e => {
      const h = e.target.closest('.mt .pt .heart[data-vid]'); if (!h) return;
      e.preventDefault();
      if (h.getAttribute('aria-pressed') === 'true') { location.href = '/shop/wishlist'; return; }
      try {
        await rpc('/shop/wishlist/add', { product_id: +h.dataset.vid });
        h.setAttribute('aria-pressed', 'true');
        $$('.my_wish_quantity').forEach(el => { el.textContent = (+el.textContent || 0) + 1; el.classList.remove('d-none'); });
        toast(`<span>${T('saved')}</span><a href="/shop/wishlist">${T('seeSaved')}</a>`);
      } catch (err) { toast(`<span>${T('fail')}</span>`); }
    });
  }

  /* ---------- header, side menu, shop filters ---------- */
  function chrome() {
    const side = $('#mtSide'), bg = $('#mtSideBg'), burger = $('[data-mt-side="open"]');
    const setSide = open => { if (!side) return; side.hidden = bg.hidden = !open; if (burger) burger.setAttribute('aria-expanded', String(open)); document.documentElement.classList.toggle('mt-noscroll', open); if (open) { const x = side.querySelector('.xbtn'); if (x) x.focus(); } };
    document.addEventListener('click', e => { const t = e.target.closest('[data-mt-side]'); if (t) { e.preventDefault(); setSide(t.dataset.mtSide === 'open'); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && side && !side.hidden) setSide(false); });
    const hs = $('.mt-hsearch');
    if (hs) hs.addEventListener('submit', () => { const c = $('#mtscat'); if (c && c.value) hs.action = c.value; });
    try { const a = JSON.parse(localStorage.getItem('mt-area') || 'null'); if (a) $$('.mt-deliverto').forEach(el => el.textContent = a[0]); } catch (e) {}
    $$('.mt .mt-sort').forEach(s => s.addEventListener('change', () => { location.href = s.value; }));
    $$('.mt .filters .fbtn').forEach(b => b.addEventListener('click', () => { const f = b.closest('.filters'); const o = !f.classList.contains('open'); f.classList.toggle('open', o); b.setAttribute('aria-expanded', String(o)); }));
  }

  /* ---------- live search suggestions under the header search ---------- */
  function liveSearch() {
    const form = $('.mt-hsearch'), q = $('#mtq'); if (!form || !q) return;
    const box = document.createElement('div'); box.className = 'mt-suggest'; box.id = 'mtSuggest'; box.setAttribute('role', 'listbox'); box.hidden = true;
    form.appendChild(box);
    q.setAttribute('role', 'combobox'); q.setAttribute('aria-autocomplete', 'list'); q.setAttribute('aria-controls', 'mtSuggest'); q.setAttribute('aria-expanded', 'false');
    const cats = $$('#mtscat option').filter(o => o.value !== '/shop').map(o => [o.textContent.trim(), o.value]);
    let timer = 0, seq = 0, idx = -1;
    const close = () => { box.hidden = true; q.setAttribute('aria-expanded', 'false'); idx = -1; };
    const items = () => $$('.mt-suggest [role="option"]');
    const mark = i => { const it = items(); it.forEach((el, k) => el.setAttribute('aria-selected', String(k === i))); idx = i; if (it[i]) it[i].scrollIntoView({ block: 'nearest' }); };
    const all = term => `/shop?search=${encodeURIComponent(term)}`;
    async function run(term) {
      const my = ++seq;
      box.hidden = false; q.setAttribute('aria-expanded', 'true');
      box.innerHTML = `<div class="sg-msg">${T('searching')}</div>`;
      let r;
      try { r = await rpc('/website/snippet/autocomplete', { search_type: 'products_only', term, order: 'name asc', limit: 6, max_nb_chars: 120, options: { displayImage: true, displayDescription: false, displayExtraLink: false, displayDetail: true, allowFuzzy: true } }); }
      catch (e) { if (my === seq) box.innerHTML = `<div class="sg-msg">${T('searchFail')}</div>`; return; }
      if (my !== seq) return;
      const low = term.toLowerCase();
      const cm = cats.filter(c => c[0].toLowerCase().includes(low)).slice(0, 3);
      const res = (r && r.results) || [];
      let h = '';
      if (r && r.fuzzy_search) h += `<div class="sg-msg">${T('showingFor')} <b>${esc2(r.fuzzy_search)}</b></div>`;
      if (cm.length) h += `<div class="sg-cats">${cm.map(c => `<a role="option" class="sg-cat" href="${c[1]}">${esc2(c[0])}</a>`).join('')}</div>`;
      h += res.map(x => `<a role="option" class="sg-it" href="${x.website_url}"><img src="${x.image_url}" alt="" width="44" height="44" loading="lazy"><span class="sg-n">${x.name}</span><span class="sg-p">${x.detail_strike ? `<s>${x.detail_strike}</s> ` : ''}${x.detail || ''}</span></a>`).join('');
      if (!res.length && !cm.length) h += `<div class="sg-msg">${T('noResults')} <b>${esc2(term)}</b></div>`;
      if (r && r.results_count) h += `<a role="option" class="sg-all" href="${all(term)}">${T('seeAll', { n: r.results_count })}</a>`;
      box.innerHTML = h; idx = -1;
    }
    q.addEventListener('input', () => {
      clearTimeout(timer); const term = q.value.trim();
      if (term.length < 2) { seq++; close(); return; }
      timer = setTimeout(() => run(term), 220);
    });
    q.addEventListener('focus', () => { if (q.value.trim().length >= 2 && box.innerHTML) { box.hidden = false; q.setAttribute('aria-expanded', 'true'); } });
    q.addEventListener('keydown', e => {
      if (box.hidden) return; const it = items();
      if (e.key === 'ArrowDown') { e.preventDefault(); mark(Math.min(it.length - 1, idx + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark(Math.max(-1, idx - 1)); }
      else if (e.key === 'Enter' && idx >= 0 && it[idx]) { e.preventDefault(); location.href = it[idx].href; }
      else if (e.key === 'Escape') { close(); }
    });
    document.addEventListener('click', e => { if (!form.contains(e.target)) close(); });
  }

  /* ---------- account menu (sign in, my account, log out) ---------- */
  function accountMenu() {
    const btn = $('[data-mt-acct="toggle"]'), menu = $('#mtAcct'); if (!btn || !menu) return;
    const set = open => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); set(menu.hidden); if (!menu.hidden) { const f = menu.querySelector('a'); if (f) f.focus(); } });
    document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.acct-wrap')) set(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
  }

  function init() { if (!$('.mt')) return; fillDelivery(); zoneChecker(); slider(); motion(); tabs(); cart(); steppers(); hearts(); chrome(); liveSearch(); accountMenu(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
