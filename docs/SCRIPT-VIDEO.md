# Odoo 19 · Script du montage de deux minutes

Le montage est silencieux. Ce texte peut servir de narration. Seuls les extraits de démonstration sont filmés pendant une charge. Les autres écrans présentent les résultats enregistrés.

| Temps | Écran | Texte à dire |
|---|---|---|
| 00:00–00:10 | Odoo 19, variation du P95 | « J’ai cherché à comprendre quand Odoo commence à ralentir. Sur un même palier, le P95 médian baisse de 96 % après un seul changement. » |
| 00:10–00:22 | Rapport Playwright anonymisé | « Le laboratoire couvre quinze cas fonctionnels. Ce tableau reprend le dernier résultat de chaque cas, issu de plusieurs sessions. Les détails de connexion restent privés. » |
| 00:22–00:34 | TC007, TC010 et TC015 | « Je recalcule le montant du devis avec ses taxes et je vérifie la variation exacte du stock. Un devis créé dans le navigateur est aussi contrôlé par RPC. » |
| 00:34–00:46 | Extrait réel k6 Load | « Voici une démonstration des lectures en charge. Les sessions sont préparées avant les essais comparatifs. Pour éviter de perturber les mesures, j’ai filmé la démonstration séparément. » |
| 00:46–00:58 | Extrait réel Grafana | « Grafana affiche les données de cette démonstration depuis InfluxDB. Je surveille le débit servi et les temps de réponse, en particulier les requêtes les plus lentes. » |
| 00:58–01:10 | Sources de diagnostic | « Pendant les premiers paliers, le temps hors SQL domine dans les journaux Odoo. J’ai également contrôlé les verrous PostgreSQL, la mémoire et le CPU du générateur. » |
| 01:10–01:22 | P95 avant et après | « À quatre-vingts itérations par seconde, le passage à deux workers réduit le P95 médian de 933 à 36 millisecondes. J’ai répété chaque configuration trois fois. » |
| 01:22–01:34 | Débit et départs manqués | « Le débit monte à environ cent vingt requêtes par seconde. Les trois paliers après modification tiennent la cadence pendant une minute, sans départ manqué. » |
| 01:34–01:46 | Mémoire Odoo | « Cette amélioration coûte environ 294 mébioctets supplémentaires. Avant de recommander ce réglage, je veux aussi savoir si Odoo tient une charge prolongée. » |
| 01:46–02:00 | Verdict endurance et pics | « Sur vingt minutes, aucune requête HTTP n’échoue, mais 155 départs sont manqués. Le test échoue. Pour comprendre ces deux pics, je recommande de séparer le générateur et le serveur. » |

### Variante finale · contre-épreuve à 320 VU

Pour [la vidéo mise à jour](video/odoo-qa-endurance.mp4), remplacer les quatorze dernières secondes par « Avec davantage de sessions disponibles, k6 tient la cadence pendant vingt minutes. Les seuils passent, mais 153 requêtes échouent et le P99 augmente. Le serveur reste à surveiller. »
