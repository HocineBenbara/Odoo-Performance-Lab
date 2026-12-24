# Odoo 19 · QA automation and performance

This lab measures how Odoo handles read traffic and checks business workflows through the browser and RPC.

**At 80 iterations/s, median HTTP P95 fell from 933.04 to 35.54 ms** with two workers across three runs per configuration. Median run-average Odoo memory increased from 180.09 to 474.51 MiB.

![Grafana latency and throughput during the Load demo](docs/images/grafana-load.png)

*Actual Load demo frame. Recording took place separately from comparative benchmarks.*

```mermaid
flowchart LR
  P[Playwright and TypeScript] -->|Chromium and RPC| O[Odoo 19]
  K[k6] -->|HTTP and RPC| O
  O --> D[(PostgreSQL 16)]
  K --> I[(InfluxDB)] --> G[Grafana]
  P --> R[HTML report]
  K --> R
  D -->|pg_stat_statements| M[Diagnostics]
  H[Windows and Docker Desktop] -->|CPU and memory| M
```

## Installation

Use Windows, PowerShell, Docker Desktop with WSL2, Node.js 24, npm and k6. Prepare a local QA database with Sales, Contacts, CRM, Purchase and Inventory, a test user and synthetic records. Keep .env, .env.qa and private/ confidential. Supply your own database and credentials.

```powershell
npm ci
npx playwright install chromium
docker compose ps
. .\scripts\Set-QaSession.ps1
npm run test:read
npm run k6:smoke
npm run report:check
npm run report:open
```

## Coverage and permissions

The [test plan](docs/TEST-PLAN.md) covers 15 cases. TC001–005 exercise authentication, contacts, sales, inventory and CRM. TC006–010 cover customer creation, quotations, sales confirmation, purchasing and stock receipt. TC011–012 check PDF and XLSX files. Playwright adds TC013 (invalid password), TC014 (system parameter access denied) and TC015 (UI quotation independently verified through RPC).

TC007 recalculates the total using the QA company’s tax-exclusive percentage rates. TC010 checks the exact on-hand increase at the destination. Avoid concurrent stock movements. Dependent cases require private/qa-fixtures.json. Run `npm run fixtures` only on an authorized database. TC014 and TC015 require ALLOW_WRITES=1. TC014 uses the restricted QA account or a QA_LIMITED_LOGIN and QA_LIMITED_PASSWORD pair. Writes persist. Exports require separate permission. Clear the session with `. .\scripts\Clear-QaSession.ps1`.

## Method and results

The 80/20 principle prioritizes critical workflows. Mixed models 26 reads, 10 writes, 2 authentications and 2 reports per 40 business iterations. This distribution is a hypothesis. Each iteration may generate multiple requests. The three additional Playwright cases are excluded from k6.

- `npm run test:list` lists tests. `npm test` runs the suite subject to permissions.
- `npm run k6:baseline`, `npm run k6:load` and `npm run k6:stress` exercise reads. Run `npm run k6:mixed` only with write and export approval.
- For isolated comparisons, enable pg_stat_statements and ensure Docker access to odoo-erp and odoo-db. Both profiles read .env.qa. Use a dedicated terminal.

```powershell
$env:QA_RATE='80'
$env:QA_POOL='96'
npm run k6:constant
npm run k6:breakpoint
```

Exit 99 indicates a threshold failure. Compare active-phase metrics. Global summaries include setup. See the [performance report in French](docs/RAPPORT-PERFORMANCE.md).

## Reports and recordings

`npm run report` builds Test_Results/index.html from local runs. `npm run report:public` builds portfolio.html without private links. The functional pass rate uses the latest result per case and excludes SKIP and NOT RUN. Individual reports remain in Test_Results/playwright and Test_Results/k6.

Start monitoring with `.\scripts\Start-Monitoring.ps1`. Run `npm run demo` alone to capture Load and [Grafana](http://127.0.0.1:3000/d/odoo-erp-k6/odoo). Business data is fictional. The [interactive portfolio](docs/index.html) includes results and six videos. Run `npm run report:share` to create Test_Results/portfolio-videos.html for offline sharing as a single file.

[Français](README.md) · [Video script](docs/SCRIPT-VIDEO.md) · [Technical guide](README-Performance-Lab.md)

## Pre-publication checks

[.env.example](.env.example) and [.env.qa.example](.env.qa.example) list the required settings. Create only missing local files. Supply private/odoo.conf for the Docker mount. Keep real values, backups and traces out of Git. Run `node scripts/Audit.mjs` in the repository to check candidate files for known local secrets. Review media manually.

Run `npm run k6:endurance` for 20 minutes at 60 iterations/s with 320 preallocated VUs. It requires the same access as the constant profile and performs read-only business operations. Record demos and encode videos outside benchmark windows.

[French video · 2 min](docs/video/odoo-qa-endurance.mp4) · [Endurance findings](docs/ENDURANCE.md) · [Performance PDF](docs/RAPPORT-PERFORMANCE.pdf)

**Endurance · PASS with caveats.** The initial run with 96 VUs dropped 155 iterations. With 320 preallocated VUs, no iterations were dropped over 20 minutes at 60 iterations/s. The 153 HTTP errors (0.142%) are below the 1% threshold. P99 rose from 133.54 to 234.34 ms. [The original video](docs/video/odoo-qa.mp4) documents the first run.
