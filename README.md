# Odoo 19 · Automatisation QA et performance

Ce laboratoire mesure comment Odoo traite les lectures commerciales sous charge et vérifie les opérations métier par navigateur et RPC.

**À 80 itérations/s, le P95 HTTP médian est passé de 933,04 à 35,54 ms** avec deux workers, sur trois essais par configuration. La mémoire moyenne médiane du conteneur Odoo est passée de 180,09 à 474,51 Mio.

![Latences et débit du tableau Grafana pendant la démonstration Load](docs/images/grafana-load.png)

*Capture réelle de la démonstration Load, enregistrée séparément des essais comparatifs.*

```mermaid
flowchart LR
  P[Playwright et TypeScript] -->|Chromium et RPC| O[Odoo 19]
  K[k6] -->|HTTP et RPC| O
  O --> D[(PostgreSQL 16)]
  K --> I[(InfluxDB)] --> G[Grafana]
  P --> R[Rapport HTML]
  K --> R
  D -->|pg_stat_statements| M[Diagnostic]
  H[Windows et Docker Desktop] -->|CPU et mémoire| M
```

## Installation

Prévoir Windows, PowerShell, Docker Desktop avec WSL2, Node.js 24, npm et k6. Utiliser une base QA locale préparée avec les modules Ventes, Contacts, CRM, Achats et Inventaire, un utilisateur de test et des données synthétiques. Les fichiers locaux .env, .env.qa et private/ restent confidentiels. Le dépôt ne fournit aucune base ni aucun mot de passe.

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

## Couverture et sécurité

Le [plan de test](docs/TEST-PLAN.md) détaille les 15 cas. TC001–005 couvrent la connexion, les contacts, les ventes, le stock et le CRM. TC006–010 couvrent client, devis, confirmation de vente, achat et réception. TC011–012 contrôlent les fichiers PDF et XLSX. Playwright ajoute TC013 (mot de passe incorrect), TC014 (refus d’accès aux paramètres) et TC015 (devis créé en interface et relu par RPC).

TC007 recalcule le total TTC avec les taxes proportionnelles hors prix de la société QA. TC010 vérifie la variation exacte du stock physique à destination, sans mouvement concurrent. Les scénarios dépendants utilisent private/qa-fixtures.json. Préparer ces données avec `npm run fixtures` uniquement sur une base autorisée. TC014 et TC015 exigent ALLOW_WRITES=1. Le compte QA doit être limité pour TC014. Une paire QA_LIMITED_LOGIN et QA_LIMITED_PASSWORD peut le remplacer. Les écritures persistent. Les exports nécessitent une autorisation distincte. Fermer la session avec `. .\scripts\Clear-QaSession.ps1`.

## Protocole et résultats

Le principe 80/20 guide la sélection des parcours critiques. Mixed représente une hypothèse de 26 lectures, 10 écritures, 2 authentifications et 2 rapports par 40 itérations. Une itération peut déclencher plusieurs requêtes. Les nouveaux cas Playwright sont exclus de k6.

- `npm run test:list` inventorie les tests. `npm test` les exécute selon les autorisations.
- `npm run k6:baseline`, `npm run k6:load` et `npm run k6:stress` mesurent les lectures. Réserver `npm run k6:mixed` aux écritures et exports autorisés.
- Pour reproduire les essais isolés, activer pg_stat_statements et disposer de l’accès Docker à odoo-erp et odoo-db. Les profils lisent .env.qa. Utiliser un terminal dédié.

```powershell
$env:QA_RATE='80'
$env:QA_POOL='96'
npm run k6:constant
npm run k6:breakpoint
```

Le code 99 signale un seuil franchi. Comparer les mesures de la phase active. Le résumé global inclut aussi la préparation. Voir le [rapport de performance](docs/RAPPORT-PERFORMANCE.md).

## Rapports et vidéos

`npm run report` génère Test_Results/index.html depuis les résultats locaux. `npm run report:public` produit portfolio.html sans liens privés. Le taux fonctionnel utilise le dernier résultat par cas et exclut SKIP et NOT RUN. Les rapports individuels restent dans Test_Results/playwright et Test_Results/k6.

Démarrer la surveillance avec `.\scripts\Start-Monitoring.ps1`. Exécuter `npm run demo` seul pour filmer Load puis [Grafana](http://127.0.0.1:3000/d/odoo-erp-k6/odoo). Les données métier sont fictives. Le [portfolio interactif](docs/index.html) réunit les résultats et six vidéos. Exécuter `npm run report:share` pour créer Test_Results/portfolio-videos.html, un fichier unique à partager hors ligne.

[English](README.en.md) · [Script vidéo](docs/SCRIPT-VIDEO.md) · [Guide technique](README-Performance-Lab.md)

## Vérification avant publication

Les modèles [.env.example](.env.example) et [.env.qa.example](.env.qa.example) indiquent les paramètres requis. Créer uniquement les fichiers locaux manquants. Fournir également private/odoo.conf pour le montage Docker. Ne jamais versionner les valeurs réelles, les sauvegardes ou les traces. Exécuter `node scripts/Audit.mjs` depuis le dépôt pour rechercher les secrets locaux connus dans les fichiers candidats. Relire manuellement les médias.

Le profil `npm run k6:endurance` utilise 320 VU préalloués, 60 itérations/s et 20 minutes de mesure. Il requiert les mêmes accès que le profil constant, sans écriture métier. Exécuter la démo et l’encodage vidéo en dehors des mesures.

[Présentation vidéo · 2 min](docs/video/odoo-qa-endurance.mp4) · [Résultats d’endurance](docs/ENDURANCE.md) · [Rapport PDF](docs/RAPPORT-PERFORMANCE.pdf)

**Endurance · PASS sous réserve.** La première exécution avec 96 VU a manqué 155 départs. Avec 320 VU préalloués, aucun départ manqué sur 20 minutes à 60 itérations/s. Les 153 erreurs HTTP (0,142 %) restent sous le seuil de 1 %. Le P99 a augmenté de 133,54 à 234,34 ms. [La vidéo initiale](docs/video/odoo-qa.mp4) documente le premier essai.
