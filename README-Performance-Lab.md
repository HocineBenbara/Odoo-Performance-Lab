# Odoo ERP Performance Lab — v2
**Guide d'exécution bilingue / Bilingual execution guide**

## 1. Objectif / Goal
Twelve critical ERP scenarios following a proposed 80/20 approach: authentication, reads, writes and reports. Playwright validates UI login/search and authenticated business operations; k6 exercises the same backend business operations under load; Grafana visualizes the collected metrics.

Douze parcours ERP prioritaires. Playwright vérifie l'interface de connexion/recherche et les opérations métier HTTP/RPC; k6 exerce la charge sur le backend; Grafana visualise les métriques. Il ne s'agit pas de douze parcours entièrement automatisés dans le navigateur.

Environment: Windows + Docker Desktop/WSL2, Odoo 19, PostgreSQL 16, Node/npm, Playwright and k6 installed. The existing Odoo containers, configuration and database are preserved. The test kit is not an Odoo installer.

## 2. Installation
Voir [README.md](README.md) pour le portfolio et les vidéos. From the project root / Depuis la racine du projet

```powershell
# Depuis la racine du d?p?t / From the repository root
npm install
npm run test:list
docker compose ps
```

Playwright discovers 15 tests. TC001–TC012 also run in k6. TC013–TC015 are Playwright-only.

Les quinze tests doivent être affichés par npm run test:list. Ne pas publier .env, odoo_conf.txt, private/ ni les sauvegardes. Ajouter à .gitignore ne retire pas les fichiers déjà suivis par Git; vérifiez git status et git ls-files avant une publication.

## 3. Connecter le compte QA / Configure the QA account

```powershell
. .\scripts\Set-QaSession.ps1
```

Use the **QA Tester Odoo password**, not the database password or Odoo master password. Password is requested interactively, never placed in source or command history; it remains accessible to child processes in the current terminal. Close the terminal or run scripts/Clear-QaSession.ps1 when finished.

Defaults / Valeurs par défaut:
- ODOO_URL = http://localhost:8069
- ODOO_DB = odoo_perf
- ODOO_LOGIN = <QA login>
- ODOO_COMPANY = <QA company>

If your actual database or company differs, adjust the environment variable after running the script. Keep the company fixed on the intended test company. The code only targets HTTP localhost/127.0.0.1. Keep Odoo's UI language English for the two UI tests; QA_CONTACT_SEARCH may override the Azure Interior search.

## 4. Start with reads / Commencer en lecture seule

```powershell
npm run test:read
npm run k6:smoke
```

TC001–TC005 are selected in the Playwright read run; k6 smoke executes TC002–TC005 exactly once each plus setup/login. TC003 needs at least one accessible sales order/quotation; an empty QA company can legitimately cause failure until the fixture is prepared. TC005 allows an empty CRM pipeline, so use realistic demo leads for a meaningful performance result. Authentication is also independently testable:

```powershell
npm run k6:case -- --case=TC001
```

For the HTML Playwright report, open the html/index.html inside the timestamped Test_Results/playwright directory.

## 5. Prepare realistic synthetic data / Préparer les données de test

**Only on a disposable lab database.** Take a database + Odoo filestore backup before enabling writes. For the QA company, ensure products, sales, purchases, inventory and a receipt picking type/warehouse are configured. The current QA access can be insufficient for creating stockable products or reading warehouse configuration; consult an administrator instead of granting unrestricted access blindly.

```powershell
$env:ALLOW_WRITES = "1"
npm run fixtures
$env:ALLOW_WRITES = "0"
```

Creates or reuses QA-PERF-FIXTURE synthetic data: two products, a customer, a supplier, and a draft quotation. Stores local IDs in private/qa-fixtures.json. If the DB is restored or recreated, run fixtures again before any write/report scenarios. Grant only required permissions on the lab account. No email is sent deliberately, no invoice posted, no existing demo order confirmed. Automation/customizations can still trigger side effects: use an isolated lab.

## 6. Run the full suite / Lancer la suite complète

```powershell
# Explicitly authorize dedicated test writes / Autoriser les écritures
$env:ALLOW_WRITES = "1"
npm test
$env:ALLOW_WRITES = "0"
```

TC012 is **skipped** unless ALLOW_EXPORTS=1; the account also needs the export permission. An authorized administrator can enable export permission for this QA user in the test company, if specifically needed. Then:

```powershell
$env:ALLOW_WRITES = "1"
$env:ALLOW_EXPORTS = "1"
npm test
$env:ALLOW_WRITES = "0"
$env:ALLOW_EXPORTS = "0"
```

Run an individual case: npm test -- --grep TC007 (with required opt-in/fixtures). All scenarios are implemented, but skipped cases do not count as successful execution. No retries for writes. Restore the backup between comparable runs: test writes persist and increase data volume. Do not blindly delete sales/stock records.

## 7. k6 execution profiles / Profils de charge

| npm script | VUs | Workload |
|---|---|---|
| k6:smoke | 1 | 4 read iterations |
| k6:baseline | 1 | 2 minutes read only |
| k6:load | 0 → 5 → 0 | 3 minutes read only |
| k6:stress | 0 → 5 → 10 → 20 → 0 | 3 minutes read only |
| k6:write | 1 | 5 write iterations, explicit consent |
| k6:reports | 1 | 2 report iterations, explicit export consent |
| k6:mixed | 2 | Exactly 40 planned business iterations, write + export consent |
| k6:case | 1 | One selected case, e.g. TC007 |

Start with smoke, then baseline, then load. Stress is optional and bounded. Stop with Ctrl+C if the host becomes unstable. Use Grafana only on the local map of observed metrics, never as a substitute for assertions.

```powershell
npm run k6:baseline
npm run k6:load
# Optional / Facultatif, after validating health and baseline:
npm run k6:stress
```

Mixed profile: 65% reads (26), 25% writes (10), 5% authentication (2), 5% reports (2). This is an illustrative usage hypothesis, not observed telemetry. If permission is missing, run separate read/PDF or write profiles instead; the mixed profile refuses to start without opt-in.

```powershell
$env:ALLOW_WRITES = "1"
$env:ALLOW_EXPORTS = "1"
npm run k6:mixed
$env:ALLOW_WRITES = "0"
$env:ALLOW_EXPORTS = "0"
```

To diagnose one authorized PDF generation: npm run k6:case -- --case=TC011. Each test writes an isolated summary.json and run.json, and requests the built-in k6 HTML dashboard export. Dashboard HTML creation depends on the installed k6 version and a sufficiently long run; summary.json is the fallback. No fabricated results.

## 8. Grafana (optional monitoring / surveillance facultative)

Start the independent local monitoring stack, using local .env settings:

```powershell
.\scripts\Start-Monitoring.ps1
$env:USE_GRAFANA = "1"
npm run k6:load
```

Open http://localhost:3000 → sign in as admin → Dashboards → Odoo Performance → Odoo ERP Performance | k6. Select the time interval matching the run. The InfluxDB v1 local output is deliberately isolated and unauthenticated on loopback; do not expose port 8086 externally. Grafana password is persisted by Grafana's initial database configuration. This stack is for local testing, not a hardened production deployment.

To stop without erasing stored metrics:

```powershell
.\scripts\Stop-Monitoring.ps1
$env:USE_GRAFANA = "0"
. .\scripts\Clear-QaSession.ps1
```

The monitoring stack does not automatically track server CPU/RAM. In a separate terminal, use docker stats odoo-erp odoo-db (or the actual container names) to observe Odoo/Postgres resources while the load test runs. Preserve measurements alongside results.

## 9. Reports / Rapports

- Test_Results/playwright/<run>/html/index.html, results.json.
- Test_Results/k6/<profile-run>/summary.json, run.json and dashboard.html when generated.
- docs/TEST-PLAN.md: fifteen scenarios, workload and criteria.
- docs/DOCKER-COMPARISON.md: Docker vs VMware vs Hyper-V, bilingual.
- docs/REPORT-TEMPLATE.md: report outline, no invented numbers.

TC001–002 videos are retained. Failure screenshots and traces stay private. Conserver ces preuves en local. Voir npm run report et npm run demo dans [README.md](README.md).

## 10. Validation boundaries / Limites de validation

See [the measured results and limitations](docs/RAPPORT-PERFORMANCE.md). Revalidate on each target database. Vérifier les droits, les données de test et les modules avant chaque nouvelle campagne.

References / Références:
- https://playwright.dev/docs/test-intro
- https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/shared-iterations/
- https://grafana.com/docs/k6/latest/javascript-api/k6-execution/
- https://grafana.com/docs/k6/latest/results-output/real-time/influxdb/
- https://www.odoo.com/documentation/19.0/
- https://docs.docker.com/desktop/features/wsl/
