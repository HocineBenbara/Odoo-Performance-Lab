# Test plan / Plan de test — Odoo ERP Performance

| ID | Catégorie / Category | Scénario / Scenario | Vérification / Assertion | Mode Playwright |
|---|---|---|---|---|
| TC001 | Auth | Connexion et déconnexion / Login and logout | Session ouverte puis fermée / Session opens then closes | UI |
| TC002 | Read | Liste/recherche contacts / List and search contacts | Recherche UI + résultat RPC / UI search + RPC result | UI + RPC |
| TC003 | Read | Consulter/rechercher ventes / Sales list and search | Identifiant, nom, montant / ID, name, amount | RPC |
| TC004 | Read | Disponibilité de stock / Stock availability | Quantités numériques / Numeric quantities | RPC |
| TC005 | Read | Pipeline CRM / CRM pipeline | Lecture et agrégation d'un échantillon / Sample read and aggregation | RPC |
| TC006 | Write | Créer un client / Create customer | Enregistrement relu / Record read back | RPC |
| TC007 | Write | Devis deux produits / Two-item quotation | Deux lignes et total TTC exact à la précision monétaire / Two lines and exact tax-inclusive amount | RPC |
| TC008 | Write | Confirmer une vente / Confirm a sale | État sale / Sale state | RPC |
| TC009 | Write | Créer une demande de prix d'achat / Create purchase RFQ | État draft, ligne et référence / Draft, line and reference | RPC |
| TC010 | Write | Valider réception / Validate stock receipt | État done et hausse exacte du stock à destination / Done and exact destination stock increase | RPC |
| TC011 | Report | PDF du devis / Quotation PDF | Type MIME et signature PDF / MIME type and PDF signature | HTTP |
| TC012 | Report | Export Excel / XLSX export | Type MIME et signature ZIP / MIME type and ZIP signature | HTTP |
| TC013 | Auth | Mot de passe incorrect / Invalid password | AccessDenied et aucune session authentifiée / No authenticated uid | RPC |
| TC014 | ACL | Accès aux paramètres système / System parameter access | AccessError sur search_count, sans lecture de valeur / AccessError without reading any value | RPC |
| TC015 | Write | Création de devis / Create quotation | Client, société, brouillon, produit et quantité via une session indépendante / Independent RPC checks | UI + RPC |

TC013–TC015 sont exclus de k6. TC014 et TC015 nécessitent ALLOW_WRITES=1. TC010 exige un stock sans mouvements concurrents pour ce produit et cet emplacement. TC007 utilise les taxes proportionnelles hors prix des données QA, avec arrondi par ligne.

TC013–TC015 run only in Playwright. TC014 and TC015 require ALLOW_WRITES=1. Avoid simultaneous movements for the same product and destination during TC010. TC007 assumes simple tax-exclusive percentage rates with line rounding.

TC001–TC012 are also implemented in k6 at the HTTP/RPC layer. TC005 measures data retrieval/aggregation, not browser dashboard rendering. TC009 deliberately stops at draft RFQ; no purchase confirmation or supplier email. TC011/TC012 verify file format, not all document contents.

## Workload / Modèle de charge

A **hypothetical** 80/20 workload, to be adjusted with measured production usage. Exact distribution for the bounded 40-iteration mixed run:

| Category / Catégorie | Share | Iterations |
|---|---:|---:|
| Read / Lecture | 65% | 26 |
| Write / Écriture | 25% | 10 |
| Auth / Authentification | 5% | 2 |
| Reports / Rapports | 5% | 2 |

Each iteration may use multiple HTTP requests. Startup/session requests are extra. The 1-second think time is excluded from the business duration. VUs are virtual concurrent users sharing the test account, not unique account identities. The read-only load/stress profiles are separate and do not simulate this mixed distribution.

## Initial provisional acceptance criteria / Critères initiaux provisoires
- HTTP failures < 1%, business errors < 1%, checks > 99%.
- Per-case HTTP p95 < 2 s and scenario p95 < 5 s (15 s for report cases). Global scenario p95 < 5 s for non-report profiles and < 15 s when report cases are included. Adjust after baseline.
- No universal Odoo SLA is implied. These are starting thresholds, not certified requirements.
- Review p95/p99, throughput, concurrent users, and errors; keep hardware, DB size, Odoo modules and Docker resource limits constant across comparisons.
- Save environment context: Windows/WSL2, CPU/RAM assignment, Odoo image ID, PostgreSQL image ID, DB dataset size, timestamp, concurrent background workload.
- Local load generation competes with Odoo for resources. Results are a reproducible lab baseline, not production capacity estimates.
