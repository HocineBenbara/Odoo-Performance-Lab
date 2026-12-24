Remove-Item Env:ODOO_PASSWORD -ErrorAction SilentlyContinue
$env:ALLOW_WRITES = '0'
$env:ALLOW_EXPORTS = '0'
