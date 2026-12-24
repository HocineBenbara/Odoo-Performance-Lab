# Environment choice / Choix de l'environnement

| Critère / Criterion | VMware | Docker Desktop (WSL2) | Hyper-V |
|---|---|---|---|
| Mise en place / Setup time | Plus longue / Longer | Rapide / Fast | Plus longue / Longer |
| Ressources / Resource overhead | Plus élevée / Higher | Généralement plus faible / Generally lower | Plus élevée / Higher |
| Isolation / Isolation | Très bonne / Very good | Bonne / Good | Très bonne / Very good |
| Reproductibilité / Reproducibility | Moyenne / Moderate | Excellente / Excellent | Moyenne / Moderate |
| Tests de performance / Performance testing | Oui / Yes | Oui / Yes | Oui / Yes |
| Administration / Administration | Plus complexe / More complex | Facile / Easy | Plus complexe / More complex |
| CI/CD / CI/CD fit | Possible / Possible | Très adaptée / Well suited | Possible / Possible |
| Simulation infrastructure / Infrastructure simulation | Excellente / Excellent | Possible / Possible | Excellente / Excellent |

**Selection / Choix : Docker Desktop + WSL2**, already operational on this Windows lab.
These are qualitative comparisons, not benchmark results. Docker Desktop uses a Linux VM via WSL2 on this setup; resource usage depends on configuration, workloads and storage. Hyper-V availability depends on Windows edition and hardware. VMware and Hyper-V remain appropriate when full OS isolation or production-like VM topology must be tested.
