/* Minimal Odoo JSON-RPC client for Odoo Online (Custom plan, external API).
   Settings come from Vercel environment variables, never from the code:
   ODOO_URL      https://jubo-service-de-mediation-et-consultance-jsmc.odoo.com
   ODOO_DB       database name (usually the subdomain)
   ODOO_LOGIN    login (email) of the Odoo user the API key belongs to
   ODOO_API_KEY  API key created under My Preferences, Account Security */
const cfg = () => {
  const url = (process.env.ODOO_URL || '').replace(/\/+$/, '');
  const db = process.env.ODOO_DB || (url.match(/^https?:\/\/([^.]+)\.odoo\.com/) || [])[1] || '';
  return { url, db, login: process.env.ODOO_LOGIN || '', key: process.env.ODOO_API_KEY || '' };
};
let uidCache = null;
async function rpc(service, method, args) {
  const { url } = cfg();
  const r = await fetch(url + '/jsonrpc', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', method: 'call', id: Date.now(), params: { service, method, args } })
  });
  if (!r.ok) throw new Error('odoo_http_' + r.status);
  const j = await r.json();
  if (j.error) { const e = new Error((j.error.data && j.error.data.message) || j.error.message || 'odoo_error'); e.odoo = j.error; throw e; }
  return j.result;
}
async function uid() {
  if (uidCache) return uidCache;
  const c = cfg();
  if (!c.url || !c.db || !c.login || !c.key) throw new Error('odoo_not_configured');
  const u = await rpc('common', 'authenticate', [c.db, c.login, c.key, {}]);
  if (!u) throw new Error('odoo_auth_failed');
  return (uidCache = u);
}
async function call(model, method, args = [], kwargs = {}) {
  const c = cfg();
  return rpc('object', 'execute_kw', [c.db, await uid(), c.key, model, method, args, kwargs]);
}
const fieldCache = {};
async function fields(model) {
  if (!fieldCache[model]) fieldCache[model] = await call(model, 'fields_get', [], { attributes: ['type'] });
  return fieldCache[model];
}

/* Products as the website shows them: published, can be sold, price with VAT. */
async function catalogue(tids) {
  const f = await fields('product.template');
  const has = k => !!f[k];
  const pub = has('is_published') ? 'is_published' : has('website_published') ? 'website_published' : null;
  const domain = [['sale_ok', '=', true]];
  if (pub) domain.push([pub, '=', true]);
  if (tids) domain.push(['id', 'in', tids]);
  const want = ['name', 'list_price', 'taxes_id', 'product_variant_id', 'public_categ_ids', 'qty_available', 'is_storable', 'type', 'allow_out_of_stock_order', 'default_code'].filter(has);
  const lang = process.env.ODOO_LANG || 'en_GB';
  const rows = await call('product.template', 'search_read', [domain], { fields: want, limit: 3000, context: { lang } });
  const taxIds = [...new Set(rows.flatMap(r => r.taxes_id || []))];
  const taxes = taxIds.length ? await call('account.tax', 'read', [taxIds], { fields: ['amount', 'amount_type', 'price_include'] }) : [];
  const T = Object.fromEntries(taxes.map(t => [t.id, t]));
  const catIds = [...new Set(rows.flatMap(r => r.public_categ_ids || []))];
  const cats = catIds.length ? await call('product.public.category', 'read', [catIds], { fields: ['name'], context: { lang } }) : [];
  const C = Object.fromEntries(cats.map(c => [c.id, c.name]));
  return rows.map(r => {
    let price = r.list_price;
    (r.taxes_id || []).forEach(id => { const t = T[id]; if (t && t.amount_type === 'percent' && !t.price_include) price *= 1 + t.amount / 100; });
    const tracked = r.is_storable === true || r.type === 'product';
    const qty = tracked ? Math.max(0, Math.floor(r.qty_available || 0)) : null;
    return {
      tid: r.id, vid: Array.isArray(r.product_variant_id) ? r.product_variant_id[0] : r.product_variant_id,
      name: r.name, price: Math.round(price * 100) / 100, qty,
      avail: !tracked || qty > 0 || !!r.allow_out_of_stock_order,
      cats: (r.public_categ_ids || []).map(id => C[id]).filter(Boolean)
    };
  });
}
module.exports = { cfg, call, fields, catalogue };
