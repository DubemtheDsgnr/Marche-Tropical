const { call, fields, catalogue } = require('../lib/odoo');
const ZONES = require('../lib/zones.json');
const COUNTRY = { A: 'DE', B: 'FR' };
const str = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const fail = (res, code, status = 400, extra = {}) => res.status(status).json({ ok: false, error: code, ...extra });

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return fail(res, 'method_not_allowed', 405);
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { return fail(res, 'bad_json'); } }
  b = b || {};
  if (b.website) return res.status(200).json({ ok: true, ref: 'OK' }); // honeypot: bots fill hidden fields

  const c = b.customer || {};
  const cu = { fn: str(c.fn, 80), ln: str(c.ln, 80), em: str(c.em, 120), ph: str(c.ph, 40), ad: str(c.ad, 160), fl: str(c.fl, 60), pc: str(c.pc, 12), ci: str(c.ci, 80) };
  if (!cu.fn || !cu.ln || !cu.ad || !cu.pc || !cu.ci || !cu.ph || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cu.em)) return fail(res, 'missing_fields');
  const zone = ZONES.find(z => z.id === str(b.zone, 4));
  if (!zone) return fail(res, 'bad_zone');
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 100).map(i => ({ tid: parseInt(i.tid, 10), qty: Math.min(99, Math.max(0, parseInt(i.qty, 10) || 0)) })).filter(i => i.tid > 0 && i.qty > 0);
  if (!items.length) return fail(res, 'empty_cart');
  const slot = { date: str(b.slot && b.slot.date, 10), label: str(b.slot && b.slot.label, 80) };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) return fail(res, 'bad_slot');

  try {
    const cat = await catalogue(items.map(i => i.tid));
    const byT = Object.fromEntries(cat.map(p => [p.tid, p]));
    const missing = items.filter(i => !byT[i.tid] || !byT[i.tid].avail).map(i => i.tid);
    if (missing.length) return fail(res, 'unavailable', 409, { tids: missing });
    const short = items.filter(i => byT[i.tid].qty != null && i.qty > byT[i.tid].qty && byT[i.tid].avail && byT[i.tid].qty > 0).map(i => ({ tid: i.tid, left: byT[i.tid].qty }));
    if (short.length) return fail(res, 'not_enough_stock', 409, { items: short });
    const sub = items.reduce((a, i) => a + byT[i.tid].price * i.qty, 0);
    if (sub < zone.min) return fail(res, 'below_minimum', 409, { min: zone.min });
    const fee = sub >= zone.free ? 0 : zone.fee;

    // customer: reuse by email, otherwise create
    const pf = await fields('res.partner');
    const cc = await call('res.country', 'search_read', [[['code', '=', COUNTRY[zone.id] || 'LU']]], { fields: ['id'], limit: 1 });
    const country_id = cc.length ? cc[0].id : false;
    const langs = await call('res.lang', 'search_read', [[['active', '=', true]]], { fields: ['code'] });
    const want = str(b.lang, 2) || 'fr';
    const lang = (langs.find(l => l.code.startsWith(want + '_')) || {}).code;
    const addr = { street: cu.ad, street2: cu.fl || false, zip: cu.pc, city: cu.ci, country_id, phone: cu.ph };
    const found = await call('res.partner', 'search_read', [[['email', '=ilike', cu.em], ['parent_id', '=', false]]], { fields: ['id'], limit: 1 });
    let partner, shipping;
    if (found.length) {
      partner = found[0].id;
      const sv = { parent_id: partner, type: 'delivery', name: `${cu.fn} ${cu.ln}`, ...addr };
      shipping = await call('res.partner', 'create', [sv]);
    } else {
      const pv = { name: `${cu.fn} ${cu.ln}`, email: cu.em, ...addr };
      if (lang && pf.lang) pv.lang = lang;
      partner = shipping = await call('res.partner', 'create', [pv]);
    }

    const lines = items.map(i => [0, 0, { product_id: byT[i.tid].vid, product_uom_qty: i.qty }]);
    const feeProduct = parseInt(process.env.ODOO_DELIVERY_PRODUCT_ID, 10);
    if (fee && feeProduct) lines.push([0, 0, { product_id: feeProduct, product_uom_qty: 1, price_unit: await priceExcl(feeProduct, fee) }]);
    const note = [
      `Commande du site marchetropical.lu`,
      `Livraison : ${slot.label || slot.date} (${slot.date})`,
      `Zone : ${zone.name}${b.area ? ' (' + str(b.area, 80) + ')' : ''}`,
      cu.fl ? `Étage / porte : ${cu.fl}` : '',
      `Téléphone : ${cu.ph}`,
      `Frais de livraison : ${fee ? fee.toFixed(2) + ' €' : 'offerts'}${fee && !feeProduct ? ' (à ajouter, non inclus dans la commande)' : ''}`,
      `Total affiché au client : ${(sub + fee).toFixed(2)} €`,
      `Paiement : à la livraison`
    ].filter(Boolean).join('\n');
    const so = await call('sale.order', 'create', [{ partner_id: partner, partner_invoice_id: partner, partner_shipping_id: shipping, order_line: lines, note, client_order_ref: `Web ${slot.date}`, origin: 'marchetropical.lu' }]);
    if (/^(1|true|yes)$/i.test(process.env.ODOO_CONFIRM_ORDERS || '')) await call('sale.order', 'action_confirm', [[so]]);
    const [o] = await call('sale.order', 'read', [[so]], { fields: ['name', 'amount_total'] });
    res.status(200).json({ ok: true, ref: o.name, total: o.amount_total, fee, subtotal: Math.round(sub * 100) / 100 });
  } catch (e) {
    console.error('order', e.message);
    fail(res, 'order_failed', 502);
  }
};

async function priceExcl(pid, gross) {
  const [p] = await call('product.product', 'read', [[pid]], { fields: ['taxes_id'] });
  const ids = (p && p.taxes_id) || [];
  if (!ids.length) return gross;
  const tx = await call('account.tax', 'read', [ids], { fields: ['amount', 'amount_type', 'price_include'] });
  let net = gross;
  tx.forEach(t => { if (t.amount_type === 'percent' && !t.price_include) net /= 1 + t.amount / 100; });
  return Math.round(net * 10000) / 10000;
}
