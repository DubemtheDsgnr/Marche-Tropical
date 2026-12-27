#!/usr/bin/env python3
"""Install the website module into Odoo Online through Odoo's external API.

Used by .github/workflows/deploy-odoo.yml on every push that changes odoo/marche_tropical_site.
Settings come from GitHub: secrets ODOO_LOGIN and ODOO_API_KEY (ODOO_URL and ODOO_DB have defaults in the workflow).
"""
import base64, io, json, os, sys, urllib.error, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
MOD = 'marche_tropical_site'
URL = (os.environ.get('ODOO_URL') or '').rstrip('/')
DB = os.environ.get('ODOO_DB') or ''
LOGIN = os.environ.get('ODOO_LOGIN') or ''
KEY = os.environ.get('ODOO_API_KEY') or ''

if not (URL and DB and LOGIN and KEY):
    print('::warning::Odoo deploy skipped: add the ODOO_LOGIN and ODOO_API_KEY secrets in the repository settings.')
    sys.exit(0)


KEY = KEY.strip()
LOGIN = LOGIN.strip()


def call(model, method, args, kwargs=None):
    """Odoo 19 JSON-2 API: one authenticated POST per call, the API key as a bearer token."""
    kwargs = dict(kwargs or {})
    kwargs.pop('context', None)
    if method == 'create':
        body = {'vals_list': args[0]}
    elif method in ('search_read',):
        body = {'domain': args[0], **kwargs}
    elif method == 'write':
        body = {'ids': args[0], 'vals': args[1]}
    else:
        body = {'ids': args[0], **kwargs}
    req = urllib.request.Request(f'{URL}/json/2/{model}/{method}', data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json', 'Authorization': 'bearer ' + KEY, 'X-Odoo-Database': DB})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            err = json.load(e)
            msg = err.get('message') or err
        except Exception:
            msg = e.reason
        if e.code == 401:
            raise SystemExit(f'Odoo refused the API key (HTTP 401: {msg}). Make a new key in Odoo (My Preferences, Account Security) and paste it again as the ODOO_API_KEY secret.')
        raise SystemExit(f'Odoo error on {model}.{method} (HTTP {e.code}): {msg}')


me = call('res.users', 'search_read', [[('login', '=', LOGIN)]], {'fields': ['id', 'login'], 'limit': 1})
print('Signed in to Odoo as', me[0]['login'] if me else '(user not found for ODOO_LOGIN)')


buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
    root = os.path.join(HERE, MOD)
    for dirpath, _, files in os.walk(root):
        for f in sorted(files):
            full = os.path.join(dirpath, f)
            z.write(full, os.path.relpath(full, HERE))
data = base64.b64encode(buf.getvalue()).decode()
print(f'Uploading {MOD} ({len(buf.getvalue()) // 1024} KB) to {URL}')

wizard = call('base.import.module', 'create', [[{'module_file': data, 'force': False}]])
wizard = wizard[0] if isinstance(wizard, list) else wizard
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
