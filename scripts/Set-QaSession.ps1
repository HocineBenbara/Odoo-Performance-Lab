# Dot-source / Exécuter dans le terminal courant : . .\scripts\Set-QaSession.ps1
$env:ODOO_URL = 'http://localhost:8069'
$env:ODOO_DB = 'odoo_perf'
$qa = node -e "const q=require('util').parseEnv(require('fs').readFileSync('.env.qa','utf8'));console.log(JSON.stringify([q.ODOO_LOGIN,q.ODOO_COMPANY]))" | ConvertFrom-Json
if (!$qa[0] -or !$qa[1]) {throw 'Configure .env.qa first'}
$env:ODOO_LOGIN = $qa[0]
$env:ODOO_COMPANY = $qa[1]
Remove-Variable qa
$env:ALLOW_WRITES = '0'
$env:ALLOW_EXPORTS = '0'
$secure = Read-Host 'QA Tester Odoo password / Mot de passe Odoo QA Tester' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $env:ODOO_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
Write-Host 'QA session ready. Password is stored only in the current process environment.'
