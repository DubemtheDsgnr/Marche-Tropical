#!/usr/bin/env python3
"""Install the website module into Odoo Online through Odoo's external API.

Used by .github/workflows/deploy-odoo.yml on every push that changes odoo/marche_tropical_site.
Settings come from GitHub: secrets ODOO_LOGIN and ODOO_API_KEY (ODOO_URL and ODOO_DB have defaults in the workflow).
"""
import base64, io, json, os, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = 'marche_tropical_site'
URL = (os.environ.get('ODOO_URL') or '').rstrip('/')
DB = os.environ.get('ODOO_DB') or ''
LOGIN = os.environ.get('ODOO_LOGIN') or ''
KEY = os.environ.get('ODOO_API_KEY') or ''

if not (URL and DB and LOGIN and KEY):
    print('::warning::Odoo deploy skipped: add the ODOO_LOGIN and ODOO_API_KEY secrets in the repository settings.')
    sys.exit(0)


def rpc(service, method, *args):
    body = json.dumps({'jsonrpc': '2.0', 'method': 'call', 'id': 1, 'params': {'service': service, 'method': method, 'args': list(args)}}).encode()
    req = urllib.request.Request(URL + '/jsonrpc', data=body, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=300) as r:
        res = json.load(r)
    if res.get('error'):
        err = res['error']
        raise SystemExit('Odoo error: ' + str((err.get('data') or {}).get('message') or err.get('message')))
    return res['result']


uid = rpc('common', 'login', DB, LOGIN, KEY)
if not uid:
    raise SystemExit('Odoo refused the login: check ODOO_LOGIN, ODOO_API_KEY and ODOO_DB.')


def call(model, method, args, kwargs=None):
    return rpc('object', 'execute_kw', DB, uid, KEY, model, method, args, kwargs or {})


buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
    root = os.path.join(HERE, MOD)
    for dirpath, _, files in os.walk(root):
        for f in sorted(files):
            full = os.path.join(dirpath, f)
            z.write(full, os.path.relpath(full, HERE))
data = base64.b64encode(buf.getvalue()).decode()
print(f'Uploading {MOD} ({len(buf.getvalue()) // 1024} KB) to {URL}')

wizard = call('base.import.module', 'create', [{'module_file': data, 'force': False}])
call('base.import.module', 'import_module', [[wizard]])
msg = call('base.import.module', 'read', [[wizard]], {'fields': ['import_message']})
print((msg and msg[0].get('import_message')) or 'Imported.')
# A website-specific copy of the header template (made when the header is edited in the Odoo editor) hides the new one: keep it in step.
gen = call('ir.ui.view', 'search_read', [[('key', '=', MOD + '.mt_util'), ('website_id', '=', False)]], {'fields': ['arch_db']})
cows = call('ir.ui.view', 'search_read', [[('key', '=', MOD + '.mt_util'), ('website_id', '!=', False)]], {'fields': ['id'], 'context': {'active_test': False}})
if gen and cows:
    call('ir.ui.view', 'write', [[c['id'] for c in cows], {'arch_db': gen[0]['arch_db'], 'active': True}])
    print('Header copy for the website brought in step:', [c['id'] for c in cows])
mod = call('ir.module.module', 'search_read', [[('name', '=', MOD)]], {'fields': ['state', 'latest_version']})
print('Module on Odoo:', mod)
if not mod or mod[0]['state'] != 'installed':
    raise SystemExit('The module is not installed after the import.')
