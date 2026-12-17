const { call } = require('../lib/odoo');
const str = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const hasModel = async m => (await call('ir.model', 'search_count', [[['model', '=', m]]])) > 0;

/* Contact form -> a CRM lead (or, without the CRM app, a contact with the message in its notes).
   Newsletter -> a mailing list contact (or, without Email Marketing, a contact noted as subscribed). */
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
  const email = str(b.email, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ ok: false, error: 'bad_email' });
  try {
    if (b.kind === 'newsletter') {
      if (await hasModel('mailing.contact')) {
        let list = parseInt(process.env.ODOO_MAILING_LIST_ID, 10);
        if (!list) { const l = await call('mailing.list', 'search_read', [[]], { fields: ['id'], limit: 1, order: 'id' }); list = l.length ? l[0].id : await call('mailing.list', 'create', [{ name: 'Site web' }]); }
        const ex = await call('mailing.contact', 'search_read', [[['email', '=ilike', email]]], { fields: ['id'], limit: 1 });
        if (ex.length) await call('mailing.contact', 'write', [[ex[0].id], { list_ids: [[4, list]] }]);
        else await call('mailing.contact', 'create', [{ email, name: email, list_ids: [[6, 0, [list]]] }]);
      } else {
        await call('res.partner', 'create', [{ name: email, email, comment: 'Inscription newsletter depuis marchetropical.lu' }]);
      }
      return res.status(200).json({ ok: true });
    }
    const name = str(b.name, 80), topic = str(b.topic, 60), message = str(b.message, 4000);
    if (!name || !message) return res.status(400).json({ ok: false, error: 'missing_fields' });
    if (await hasModel('crm.lead')) {
      await call('crm.lead', 'create', [{ name: `Site web : ${topic || 'Message'} (${name})`, contact_name: name, email_from: email, description: message, type: 'lead' }]);
    } else {
      await call('res.partner', 'create', [{ name, email, comment: `Message du site (${topic}) :\n${message}` }]);
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('contact', e.message);
    res.status(502).json({ ok: false, error: 'send_failed' });
  }
};
