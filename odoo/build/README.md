# Odoo module build

`../marche_tropical_site` is generated, do not edit it by hand. To rebuild after changing the site in `src/`:

1. `python3 build.py` at the repo root (rebuilds index.html)
2. `node odoo/build/export.js` (renders the redesign and saves its sections to export.json)
3. `python3 odoo/build/gen.py` (writes the Odoo module; needs `pip install libsass beautifulsoup4 lxml`)
4. Translations: `po.py` fills `fr.po` and `de.po` from the site's dictionary, recipes and `manual.json`; it needs a `mt.pot` exported from an Odoo with the module installed.
5. Zip `odoo/marche_tropical_site` and import it in Odoo: Apps, Import Module.

Odoo-only pieces live in `src_mod/`: the live product card templates, the site script and the Odoo brand stylesheet.
