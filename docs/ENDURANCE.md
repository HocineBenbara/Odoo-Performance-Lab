# Endurance k6 · Odoo 19

## Contre-épreuve · PASS avec 320 VU préalloués

La cadence de 60 itérations/s, la durée de 20 minutes, les deux workers Odoo, les lectures TC002–005 et les seuils restent identiques. Seule la réserve de sessions k6 augmente. Les délais autorisés pour préparer et fermer ces sessions sont étendus hors mesure. Les autres profils conservent leurs réglages.

| Indicateur | 96 VU · référence | 320 VU · contre-épreuve |
|---|---:|---:|
| Verdict k6 | FAIL (99) | PASS (0) |
| Départs manqués | 155 | 0 |
| Itérations terminées | 71 845 | 72 001 |
| Itérations métier réussies | 71 845 | 71 848 |
| Requêtes HTTP | 107 768 | 107 930 |
| Débit HTTP | 89,81 req/s | 89,94 req/s |
| P95 HTTP | 39,27 ms | 39,03 ms |
| P99 HTTP | 133,54 ms | 234,34 ms |
| Échecs HTTP | 0 | 153 (0,142 %) |
| Échecs métier | 0 | 153 (0,212 %) |

Le test satisfait les seuils existants, dont zéro départ manqué, P95 HTTP global au plus égal à 500 ms et erreurs sous 1 %. Le nombre d’itérations terminé est celui compté par k6. Les erreurs HTTP et métier concernent les mêmes parcours et ne doivent pas être additionnées.

Le P95 atteint 6 171,34 ms dans la fenêtre 05:30–05:40. Les 153 échecs se concentrent dans la deuxième tranche de cinq minutes. Les pics persistent malgré la réserve accrue. Le gain de trois itérations métier réussies sur une seule paire d’essais ne démontre aucune amélioration de capacité du serveur. Vérifier le chemin réseau, les files d’attente et les délais côté générateur avec un poste distinct. Ne pas généraliser ce PASS à une garantie de stabilité.

Identifiant local de la contre-épreuve : endurance-20261224231001573-970941.

## Essai initial avec 96 VU

**Verdict FAIL.** Sur 20 minutes à 60 itérations/s, k6 a exécuté 71 845 itérations et manqué 155 départs sur 72 000 prévus. Seul le seuil de zéro départ manqué échoue (code 99). Les 107 768 requêtes mesurées donnent 89,81 req/s, un P95 de 39,27 ms et un P99 de 133,54 ms. Aucune erreur HTTP ou métier n’a été enregistrée.

## Évolution par tranche de cinq minutes

| Minute | Requêtes | P95 ms | P99 ms | Départs manqués | CPU Odoo % | RAM Odoo Mio |
|---|---:|---:|---:|---:|---:|---:|
| 0–5 | 27 000 | 34,34 | 57,75 | 0 | 68,64 | 424,19 |
| 5–10 | 26 980 | 38,01 | 158,82 | 13 | 72,54 | 426,03 |
| 10–15 | 27 000 | 39,35 | 80,79 | 0 | 73,91 | 426,18 |
| 15–20 | 26 788 | 53,70 | 508,07 | 142 | 67,96 | 426,42 |

Les percentiles par tranche utilisent le rang supérieur. Les percentiles globaux viennent de k6. Les ressources sont des moyennes par tranche, avec 100 % pour un cœur.

## Deux épisodes à examiner

| Temps écoulé | P95 HTTP | P95 attente HTTP | P95 SQL Odoo | P95 hors SQL Odoo | Départs manqués |
|---|---:|---:|---:|---:|---:|
| 05:10–05:20 | 2 498,56 ms | 2 451,69 ms | 12 ms | 20 ms | 13 |
| 15:10–15:20 | 3 173,34 ms | 3 165,91 ms | 13 ms | 20 ms | 142 |

Les journaux Odoo ne montrent pas de hausse comparable dans le traitement RPC mesuré. Aucun verrou en attente n’a été observé. Le plus grand écart entre relevés de l’hôte était de 1,121 s. Les percentiles ne s’additionnent pas et les requêtes individuelles ne sont pas corrélées de bout en bout. Ces données ne permettent pas de localiser précisément le retard.

## Protocole et décision

Le 24 décembre 2026, deux workers, 96 VU préalloués et 40 lectures d’échauffement. TC002–005 tournent en boucle sans pause. Les ouvertures de session sont exclues. Le générateur partage le poste Windows avec Docker Desktop. Aucune capture vidéo pendant la mesure. La RAM moyenne Odoo monte de 2,23 Mio entre la première et la dernière tranche. Une seule série de 20 minutes ne permet pas de conclure à une fuite mémoire ou à la stabilité sur plusieurs heures.

Rejouer avec un générateur distinct et corréler les temps côté client, réseau et entrée dans les workers. Conserver le critère de zéro départ manqué. Cette exécution ne valide pas une capacité soutenue de 60 itérations/s.

## Reproduction

Exécuter `npm run k6:endurance` seul. Le code 99 laisse les fichiers de mesure disponibles. Le lanceur produit endurance.json automatiquement. Pour une ancienne exécution sans cette synthèse, passer le répertoire créé à `node scripts/Endurance.mjs Test_Results/k6/endurance-…` pour produire endurance.json. Les données détaillées restent privées dans Test_Results/k6. La campagne de référence est identifiée par endurance-20261224224156469-969256.
