const { cfg, catalogue } = require('../lib/odoo');
module.exports = async (req, res) => {
  try {
    const products = await catalogue();
    res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
    res.status(200).json({ ok: true, imgBase: cfg().url + '/web/image/product.template/', products });
  } catch (e) {
    console.error('products', e.message);
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ ok: false, error: 'catalogue_unavailable' });
  }
};
