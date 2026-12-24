# Placeholder is only needed to interpolate Compose configuration on stop.
$env:GRAFANA_ADMIN_PASSWORD = 'unused-on-stop'
try { docker compose -p odoo-perf-monitor -f monitoring/compose.monitoring.yml stop }
finally { Remove-Item Env:GRAFANA_ADMIN_PASSWORD -ErrorAction SilentlyContinue }
