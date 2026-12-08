# QualiTrack

Plateforme distribuée de contrôle et d'analyse de la qualité des données.
On importe un fichier CSV ou Excel, QualiTrack contrôle chaque ligne, détecte les anomalies,
calcule des statistiques et produit un rapport PDF / Excel.

| Couche | Technologies |
|---|---|
| Frontend | React 18 + TypeScript + Vite, Recharts |
| API | FastAPI, SQLAlchemy 2 **async** (asyncpg), JWT |
| Contrôles | `threading` (ThreadPoolExecutor) |
| Statistiques | `multiprocessing` (ProcessPoolExecutor) |
| Tâches distribuées | **Celery + Redis** (+ Flower) |
| Données | PostgreSQL, stockage privé sur volume Docker |
| Déploiement | Docker Compose |

## Démarrage

```bash
cp .env.example .env          # déjà fourni ; changez SECRET_KEY hors démo
docker compose up --build
```

| Service | URL |
|---|---|
| Application | http://localhost:3000 |
| Documentation de l'API (Swagger) | http://localhost:8000/docs |
| Flower (suivi Celery) | http://localhost:5555 |

Compte administrateur créé au premier lancement : `admin@qualitrack.local` / `admin1234`
(modifiable dans `.env`). Les autres utilisateurs créent leur compte depuis l'écran de connexion.

### Données de test

```bash
cd sample_data
python generate_sample.py 50000     # produits_50000.csv + .xlsx (≈ 50 500 lignes avec anomalies injectées)
```
`sample_data/produits_demo.csv` est le petit exemple de l'énoncé (8 lignes).

### Mode développement (sans Docker pour le code)

```bash
docker compose up db redis -d
cd backend && pip install -r requirements.txt
export DATABASE_URL=postgresql+asyncpg://qualitrack:qualitrack@localhost:5432/qualitrack
export SYNC_DATABASE_URL=postgresql+psycopg2://qualitrack:qualitrack@localhost:5432/qualitrack
export REDIS_URL=redis://localhost:6379/0 STORAGE_DIR=./storage
uvicorn app.main:app --reload                                              # terminal 1
celery -A app.worker.celery_app.celery_app worker --pool=threads -c 2 -l INFO   # terminal 2
cd ../frontend && npm install && npm run dev                               # terminal 3 → http://localhost:5173
```

## Où se trouve chaque mécanisme ?

| Mécanisme | Fichier | Fonctionnalité réelle |
|---|---|---|
| **Async/Await** | `backend/app/routers/*.py`, `database.py`, `routers/benchmark.py` | Toute l'API est asynchrone : requêtes SQL (`AsyncSession`), écriture du fichier importé par blocs (`aiofiles`), hachage bcrypt et lecture pandas déportés avec `asyncio.to_thread`. `GET /api/benchmark/async` compare N requêtes SQL l'une après l'autre vs `asyncio.gather`. |
| **Multithreading** | `backend/app/services/checks.py` | Les 4 contrôles indépendants (formats, champs manquants, doublons, valeurs) tournent chacun dans un thread. `run_checks(concurrent=False)` donne la version séquentielle. Le nom du thread est enregistré et affiché dans les résultats. |
| **Multiprocessing** | `backend/app/services/stats.py` | Moyenne / écart-type / min / max calculés par morceaux (map-reduce, fusion de Chan) et **intervalle de confiance bootstrap**, calcul CPU réparti en lots sur N processus. Même travail quel que soit N, résultats identiques. |
| **Traitement distribué** | `backend/app/worker/` | `POST /api/analyses` répond `202` immédiatement et envoie la tâche dans Redis ; un worker Celery l'exécute. Progression, statut et résultat sont écrits en base : on peut fermer ou actualiser la page. Même chose pour les rapports PDF / Excel. |

La page **Démonstration** de l'application exécute ces comparaisons en direct et affiche les temps.

### Scénario d'utilisation :

1. Connexion, puis **Mes fichiers** : importer `produits_50000.xlsx`.
2. **Nouvelle analyse** : les règles sont proposées automatiquement ; lancer.
3. **Traitements** : la progression avance (tâche Celery, identifiant visible, également dans Flower). Actualiser la page : l'état est conservé.
4. **Résultats** : score, anomalies par type, statistiques ; le panneau « Comment l'analyse a été exécutée » montre les threads et les processus utilisés.
5. **Démonstration** : lancer les mesures async, threading et multiprocessing.
6. **Rapports** : générer le PDF, le télécharger.

## Points techniques à connaître

- **Pourquoi `--pool=threads` pour Celery ?** Le pool par défaut (prefork) crée des processus « daemoniques », qui n'ont pas le droit de créer des sous-processus. Notre analyse utilise `multiprocessing`, donc le worker utilise un pool de threads (`docker-compose.yml`). Les processus enfants sont créés en mode `spawn` ; `stats.py` n'importe que la bibliothèque standard pour qu'ils démarrent vite.
- **Honnêteté des mesures.** À cause du GIL de Python, les threads n'accélèrent que les opérations qui *attendent* (I/O). C'est pourquoi la démonstration expose un paramètre de latence I/O simulée ; sans latence, le gain est faible, et c'est normal. De même, le multiprocessing n'accélère que sur une machine multi-cœurs : la page indique le nombre de cœurs du serveur.
- **Qualité d'un fichier.** Score = % de lignes sans aucune anomalie. Types détectés : champ manquant, doublon, format invalide, valeur négative, valeur nulle, hors plage, valeur incohérente (hors liste autorisée).
- **Limites volontaires** (projet simplifié) : tables créées au démarrage (`create_all`, pas de migrations Alembic) ; 50 000 anomalies stockées au maximum par analyse (les compteurs restent exacts) ; fichiers limités à 50 Mo (`MAX_UPLOAD_MB`) ; pas de HTTPS ni de limitation de débit : à ajouter pour une mise en production.

## Structure

```
qualitrack/
├── docker-compose.yml  .env.example  README.md
├── sample_data/             générateur et exemples
├── backend/app/
│   ├── main.py  config.py  database.py  models.py  schemas.py  security.py  deps.py
│   ├── routers/             auth, files, analyses, reports, dashboard, benchmark, admin
│   ├── services/            loader, checks (threads), stats (processus), analysis, reports, dispatch
│   └── worker/              celery_app.py, tasks.py
└── frontend/src/
    ├── pages/               Login, Dashboard, Files, NewAnalysis, Results, Tasks, Reports, Admin, Demo
    └── components/          Layout, ui
```

## API (préfixe `/api`)

`POST /auth/register|login` · `GET /auth/me` ·
`GET|POST /files`, `GET /files/{id}/preview|suggest`, `PATCH|DELETE /files/{id}` ·
`POST|GET /analyses`, `GET /analyses/{id}`, `/analyses/{id}/anomalies`, `/analyses/compare?ids=1,2`, `POST /analyses/{id}/cancel|retry` ·
`POST|GET /reports`, `GET /reports/{id}/download` ·
`GET /dashboard` · `GET /benchmark/async`, `POST /benchmark/threading|multiprocessing` ·
`GET /admin/users|stats`, `PATCH|DELETE /admin/users/{id}`
