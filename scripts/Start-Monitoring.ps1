docker compose --env-file .env `
  -p odoo-perf-monitor `
  -f monitoring/compose.monitoring.yml up -d

Write-Host "Grafana: http://localhost:3000"
