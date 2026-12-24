# Odoo 19 · Où les lectures ralentissent-elles ?

## 1 / 2 — Objectif et méthode

Le stress initial à 20 utilisateurs virtuels atteignait 13,34 requêtes/s avec un P95 de 57,27 ms. Chaque utilisateur attendait la réponse puis une seconde avant de repartir. Ce rythme masquait l’effet d’arrivées indépendantes. L’objectif est de mesurer le débit servi et le coût d’une modification unique du serveur.

### Protocole

Sur le même poste Windows et Docker Desktop, k6 sollicite les contacts, ventes, stocks et opportunités de la base QA. Le script prépare 96 sessions, effectue 40 lectures d’échauffement puis mesure les requêtes actives sans pause. La connexion initiale est exclue du temps métier. TC001 conserve sa propre authentification.

Chaque configuration commence par un redémarrage Odoo. Trois fois, un palier constant de 80 itérations/s pendant 60 secondes précède une rampe de 10 à 160 itérations/s au maximum. Chaque étape comporte 10 secondes de montée et 20 secondes de maintien. La rampe s’arrête dès la détection d’un P95 HTTP supérieur à 500 ms, d’erreurs supérieures à 1 % ou d’un départ manqué. Sur le palier fixe, un départ manqué ou un dépassement de latence est comptabilisé sans raccourcir la minute.

### Diagnostic avant correction

Les trois rampes avec workers à zéro franchissent le seuil de latence à 80 itérations/s. Aux paliers constants, les journaux Odoo indiquent des P95 hors SQL de 885, 909 et 881 ms. Les P95 SQL respectifs sont de 64, 65 et 64 ms. Ces percentiles ne s’additionnent pas. Aucun verrou en attente n’est observé aux instants échantillonnés.

Le processus Odoo dépasse l’équivalent d’un cœur pendant que les ressources globales restent disponibles. Les relevés de k6, PostgreSQL et de l’hôte, les délais serveur et les compteurs pg_stat_statements orientent l’enquête vers le traitement applicatif. L’instrumentation SQL reste active des deux côtés. Seul le paramètre workers passe de 0 à 2.

### Qualité des mesures

Trois rampes présentant des trous de collecte de plus de cinq secondes ont été archivées puis remplacées. Les douze essais retenus disposent de relevés continus. Aucune vidéo ne tournait pendant ces essais. Les mesures précèdent les modifications fonctionnelles. Les temps sont issus des résumés k6 filtrés sur la phase active. Le débit inclut la fin des requêtes en vol.

<div style="break-before:page"></div>

## 2 / 2 — Résultats et décision

### Palier constant · médiane [minimum – maximum]

Chaque colonne regroupe trois essais. CPU et mémoire sont d’abord moyennés par essai. Pour les conteneurs et k6, 100 % représente un cœur. Le CPU de l’hôte est rapporté à sa capacité totale. La mémoire des conteneurs exclut le cache de fichiers inactif.

| Mesure | 0 worker | 2 workers |
|---|---:|---:|
| HTTP req/s | 111,74 [110,05–112,02] | 119,99 [119,99–120,01] |
| P95 HTTP ms | 933,04 [930,86–956,88] | 35,54 [30,17–93,47] |
| P99 HTTP ms | 1 019,99 [998,81–1 050,56] | 61,84 [35,67–173,06] |
| Erreurs HTTP et métier | 0 % [0–0] | 0 % [0–0] |
| Départs manqués | 285 [273–353] | 0 [0–0] |
| Odoo CPU % | 115,04 [114,75–115,48] | 86,89 [80,46–93,84] |
| Odoo RAM Mio | 180,09 [164,80–186,33] | 474,51 [411,38–476,64] |
| PostgreSQL CPU % | 36,75 [36,74–38,93] | 31,61 [28,20–34,03] |
| PostgreSQL RAM Mio | 352,61 [325,79–357,99] | 84,60 [76,13–85,88] |
| k6 CPU % | 36,62 [28,12–39,29] | 36,67 [12,22–47,49] |
| k6 RAM Mio | 102,92 [102,86–102,99] | 91,34 [89,73–92,46] |
| Hôte CPU % | 57,88 [53,76–58,90] | 61,44 [51,08–66,80] |
| Hôte RAM Mio | 21 080,64 [20 904,49–21 490,13] | 24 145,11 [22 928,78–24 248,07] |

### Constats et limites

Le P95 médian baisse de 96,2 % et le débit servi augmente de 7,4 %. Les étendues de latence et de débit ne se chevauchent pas. Odoo utilise en contrepartie 294,42 Mio supplémentaires en médiane. Les plages de CPU de l’hôte et de k6 se chevauchent. Aucun gain fiable ne ressort pour ces deux indicateurs.

Avec deux workers, les rampes s’arrêtent à 100, 80 puis 120 itérations/s. Les départs manqués et les dépassements de latence varient. La capacité maximale durable reste inconnue. Les mesures partagent le même PC et ont été prises à des heures différentes. La charge de fond, les caches et l’ordonnancement peuvent influer sur les écarts. Trois essais ne suffisent pas à isoler chaque cause.

### Recommandation

Conserver deux workers dans ce laboratoire si le budget mémoire le permet. Confirmer sur un palier prolongé avec un générateur séparé et des séries alternées avant tout dimensionnement de production. Le retour arrière consiste à rétablir workers à zéro puis à redémarrer Odoo.
