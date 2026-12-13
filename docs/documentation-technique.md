# SUPCloud — Documentation technique

## Sommaire

1. [Architecture](#1-architecture)
2. [Choix technologiques](#2-choix-technologiques)
3. [Guide de déploiement](#3-guide-de-déploiement)
4. [Schéma de la base de données](#4-schéma-de-la-base-de-données)
5. [API REST](#5-api-rest)
6. [Stockage des fichiers](#6-stockage-des-fichiers)
7. [Sécurité](#7-sécurité)
8. [Dépannage](#8-dépannage)
9. [Développement local](#9-développement-local)

---

## 1. Architecture

L'application est composée de trois briques indépendantes, chacune dans son propre conteneur :

```mermaid
flowchart LR
    U[Navigateur] -->|HTTP :8080| F

    subgraph Docker Compose
        F["frontend<br/>nginx + React (SPA)"]
        B["backend<br/>Node.js / Express<br/>API REST JSON"]
        D[("db<br/>PostgreSQL 17")]
        S["secrets<br/>(init, s'arrête)"]
        F -->|/api/* proxy| B
        B -->|Prisma| D
        S -.->|génère les secrets| B
        S -.-> D
    end

    B -->|lecture / écriture| V[("volume uploads<br/>/data/files")]
    D --- VD[("volume db-data")]
    B -->|OAuth2| G[GitHub]
```

*Version image du schéma : [images/architecture.png](images/architecture.png).*

| Service    | Rôle |
|------------|------|
| `frontend` | Sert l'application React compilée (nginx, utilisateur non-root) et relaie `/api/*` vers le backend. Aucune logique métier. |
| `backend`  | API REST JSON : authentification, quotas, arborescence, upload/téléchargement, corbeille, ZIP, prévisualisation. |
| `db`       | PostgreSQL : métadonnées uniquement (utilisateurs, comptes OAuth, dossiers, fichiers). |
| `secrets`  | Conteneur d'initialisation : génère au premier démarrage le mot de passe de la base et la clé de signature JWT, chacun dans son propre volume, puis s'arrête. |

Le navigateur ne parle qu'au conteneur `frontend` : l'API est servie sur la même origine (`/api`), ce qui permet d'utiliser des cookies `SameSite` sans configuration CORS.

Deux réseaux Docker séparent les services :

- `front` relie `frontend` et `backend` ;
- `back` relie `backend` et `db`. Il est **interne** : la base n'est joignable que par le backend et n'a pas d'accès à Internet. Le frontend ne peut pas l'atteindre.

### Organisation du backend

Le backend suit une architecture en couches, découpée par domaine fonctionnel :

```
backend/src/
├── index.ts                 démarrage du serveur HTTP
├── app.ts                   assemblage Express (middlewares, routes)
├── config/env.ts            configuration (variables d'environnement)
├── lib/                     briques techniques : Prisma, stockage disque, erreurs
├── middleware/              authentification, protection CSRF, gestion des erreurs
└── modules/
    ├── auth/                inscription, connexion, sessions JWT, OAuth2 GitHub
    ├── users/               profil, mot de passe, calcul du quota
    └── drive/               dossiers, fichiers, upload, corbeille, ZIP, aperçu
```

- **routes** (`*.routes.ts`) : couche HTTP. Elles valident les entrées (Zod), appellent un service et mettent en forme la réponse.
- **services** (`*.service.ts`) : la logique métier (règles de nommage, quota, déplacement, corbeille). Ils ne dépendent pas d'Express.
- **accès aux données** : Prisma (ORM typé), plus deux requêtes SQL récursives (`WITH RECURSIVE`) pour parcourir l'arborescence.

### Organisation du frontend

```
frontend/src/
├── api/          client HTTP, types et fonctions d'appel de l'API
├── auth/         contexte d'authentification (utilisateur courant)
├── components/   composants réutilisables (layout, dialogues, aperçu, imports…)
├── pages/        écrans : connexion, inscription, fichiers, corbeille, paramètres
└── utils/        formatage (tailles, dates) et messages d'erreur
```

Le client ne fait qu'afficher les données et appeler l'API. Toutes les règles (quota, noms en double, droits, type de fichier prévisualisable…) sont appliquées par le backend. Par exemple, le champ `previewType` de chaque fichier est calculé par l'API.

---

## 2. Choix technologiques

| Brique | Technologie | Justification |
|---|---|---|
| Langage | **TypeScript** (front et back) | Un seul langage sur toute la stack, typage statique qui détecte les erreurs à la compilation, types cohérents entre l'API et le client. |
| Backend | **Node.js 22 + Express 5** | Modèle d'E/S non bloquant adapté aux transferts de fichiers en streaming (upload, téléchargement, ZIP à la volée). Express 5 est léger, très répandu, et gère nativement les erreurs des handlers `async`. |
| ORM | **Prisma 6** | Schéma déclaratif lisible, client typé généré, migrations SQL versionnées et appliquées automatiquement au démarrage (`prisma migrate deploy`). |
| Base de données | **PostgreSQL 17** | Base relationnelle robuste et transactionnelle : l'arborescence (dossiers/fichiers/utilisateurs) est naturellement relationnelle, avec des clés étrangères et des suppressions en cascade. Les requêtes récursives (`WITH RECURSIVE`) parcourent un sous-arbre en une seule requête. |
| Validation | **Zod** | Validation déclarative des corps de requête avec des messages d'erreur clairs. |
| Upload | **Multer** | Réception multipart en streaming directement sur disque (aucun fichier entier en mémoire), avec un moteur de stockage qui compte les octets reçus pour appliquer le quota pendant la réception. |
| ZIP | **archiver** | Compression en flux : l'archive est produite pendant le téléchargement, sans fichier temporaire. |
| Mots de passe | **bcryptjs** (12 tours) | Implémentation JavaScript de bcrypt, algorithme de hachage lent et salé, standard pour le stockage de mots de passe. Pas de module natif à compiler dans l'image Docker. |
| Sessions | **JWT** dans un cookie `httpOnly` | API sans état côté serveur (scalable horizontalement), cookie inaccessible au JavaScript (protection contre le vol de session par XSS). |
| Frontend | **React 19 + Vite + React Router** | Framework moderne à composants, large écosystème ; Vite offre un build rapide et optimisé. |
| Icônes / rendu | **lucide-react**, **marked** + **DOMPurify** | Icônes légères ; rendu Markdown avec assainissement du HTML pour l'aperçu. |
| Serveur web | **nginx** (image non-root) | Sert les fichiers statiques et fait office de reverse proxy vers l'API, avec streaming des uploads et des téléchargements. |
| Conteneurs | **Docker Compose** | Lancement de toute la stack avec une seule commande, volumes persistants, healthchecks. |

### Alternatives envisagées

| Besoin | Retenu | Écarté | Raison |
|---|---|---|---|
| Base de données | PostgreSQL | MongoDB | Les données sont relationnelles (propriétaire, parent, contenu) ; les clés étrangères, les cascades et les transactions évitent les incohérences dans l'arborescence. |
| Stockage des fichiers | Volume Docker | Objets en base (`bytea`), S3/MinIO | Le sujet impose le stockage hors base. Un volume est le plus simple à déployer avec une seule commande. MinIO ajouterait un service de plus sans bénéfice à cette échelle ; l'accès au disque est isolé dans `lib/storage.ts`, ce qui permettrait d'y passer plus tard. |
| Sessions | JWT en cookie | Sessions serveur (Redis) | Pas de service supplémentaire ; la révocation après changement de mot de passe est assurée par `token_version`. |
| Framework backend | Express | NestJS, Fastify | Express est plus simple pour une API de cette taille ; l'organisation routes/services apporte la séparation des responsabilités sans le poids de NestJS. |
| Framework frontend | React | Angular, Vue | Écosystème le plus large et composants fonctionnels simples ; Angular est plus lourd pour une application de cette taille. |

---

## 3. Guide de déploiement

### Prérequis

- Docker Engine 24+ avec **Docker Compose v2.24 ou plus récent** (`docker compose version`). Cette version est nécessaire pour le fichier `.env` facultatif (`env_file … required: false`).
- Port 8080 libre (modifiable).
- Accès à Internet au premier lancement, pour télécharger les images Docker et les dépendances.

### Lancement

```bash
git clone https://github.com/youssefrhani/supcloud2026.git supcloud
cd supcloud
docker compose up
```

L'application est disponible sur **http://localhost:8080** (ou `http://<ip-du-serveur>:8080`).

Au premier démarrage :

1. le service `secrets` génère un mot de passe PostgreSQL et une clé JWT aléatoires (volumes `db-secret` et `app-secret`) ;
2. PostgreSQL s'initialise ; Compose attend qu'il réponde (`pg_isready`) ;
3. le backend applique les migrations de la base puis démarre ; Compose attend que `/api/health` réponde ;
4. nginx démarre, sert l'interface et relaie l'API.

`docker compose ps` affiche l'état `healthy` de chaque service. Aucun fichier `.env` n'est nécessaire pour démarrer. Pour lancer en arrière-plan : `docker compose up -d`.

### Configuration (optionnelle)

Copier `.env.example` en `.env` et adapter :

| Variable | Défaut | Description |
|---|---|---|
| `HTTP_PORT` | `8080` | Port publié pour l'interface web. **Si vous le changez, mettez aussi à jour `PUBLIC_URL`.** |
| `PUBLIC_URL` | `http://localhost:8080` | URL publique de l'application, utilisée pour l'URL de retour OAuth. |
| `COOKIE_SECURE` | `false` | `true` si l'application est servie en HTTPS (cookies `Secure` + HSTS). |
| `GITHUB_CLIENT_ID` | vide | Identifiant de l'application OAuth GitHub. |
| `GITHUB_CLIENT_SECRET` | vide | Secret de l'application OAuth GitHub. |
| `USER_QUOTA_GB` | `30` | Quota attribué aux **nouveaux** comptes (à ajouter dans `.env` si besoin). |

Le fichier `.env` est exclu du dépôt Git (`.gitignore`). Après une modification : `docker compose up -d`.

### Activer la connexion GitHub (OAuth2)

1. Sur GitHub : **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Renseigner :
   - *Homepage URL* : la valeur de `PUBLIC_URL`, par exemple `http://<ip-du-serveur>:8080` ;
   - *Authorization callback URL* : `PUBLIC_URL` suivi de `/api/auth/github/callback`.
3. Générer un *client secret*, puis compléter `.env` :
   ```env
   PUBLIC_URL=http://<ip-du-serveur>:8080
   GITHUB_CLIENT_ID=<client id>
   GITHUB_CLIENT_SECRET=<client secret>
   ```
4. Redémarrer le backend : `docker compose up -d backend`.

Une **GitHub App** (identifiant commençant par `Iv`) fonctionne aussi : renseigner la même *Callback URL* et accorder la permission de compte *Email addresses* en lecture seule. Sans cette permission, SUPCloud utilise l'e-mail public du profil GitHub.

Le bouton « Continuer avec GitHub » apparaît alors sur les pages de connexion et d'inscription, et l'association devient possible depuis les paramètres.

### Mise en production (HTTPS)

nginx écoute en HTTP uniquement. Pour une exposition publique, placer un reverse proxy HTTPS devant le port publié (Caddy, Traefik, nginx avec Let's Encrypt…), puis dans `.env` :

```env
PUBLIC_URL=https://cloud.example.com
COOKIE_SECURE=true
```

L'URL de retour de l'application GitHub doit être mise à jour avec la nouvelle adresse.

### Persistance

| Volume | Contenu |
|---|---|
| `db-data` | Données PostgreSQL. |
| `uploads` | Fichiers des utilisateurs (`/data/files/<id utilisateur>/<clé>`). |
| `db-secret` | Mot de passe de la base (monté dans `db` et `backend`). |
| `app-secret` | Clé de signature JWT (montée dans `backend` uniquement). |

Les données survivent à `docker compose down` / `up` et aux redémarrages. **`docker compose down -v` supprime les volumes, donc toutes les données.**

### Commandes utiles

```bash
docker compose ps                   # état et santé des services
docker compose logs -f backend      # journaux de l'API
docker compose up -d --build        # reconstruire après une mise à jour du code
docker compose exec db psql -U supcloud   # console SQL
```

### Sauvegarde

```bash
docker compose exec -T db pg_dump -U supcloud supcloud > supcloud.sql
docker run --rm -v supcloud_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

Le préfixe `supcloud_` des volumes vient du nom de projet défini dans `docker-compose.yml`.

### Restauration

Sur une installation vide (par exemple après `docker compose down -v`) :

```bash
docker compose up -d db                                            # base seule, encore vide
docker compose exec -T db psql -U supcloud -d supcloud < supcloud.sql
docker run --rm -v supcloud_uploads:/data -v "$PWD":/backup alpine tar xzf /backup/uploads.tgz -C /data
docker compose up -d                                               # reste de la stack
```

Les sessions ouvertes avant la restauration ne sont plus valides si la clé JWT a été régénérée : les utilisateurs se reconnectent simplement.

---

## 4. Schéma de la base de données

```mermaid
erDiagram
    users ||--o{ oauth_accounts : "possède"
    users ||--o{ folders : "possède"
    users ||--o{ files : "possède"
    folders |o--o{ folders : "contient"
    folders |o--o{ files : "contient"

    users {
        uuid id PK
        text email UK
        text name
        text password_hash "NULL si compte OAuth uniquement"
        int token_version "invalide les sessions"
        bigint quota_bytes "USER_QUOTA_GB, fixé à la création"
        timestamp created_at
        timestamp updated_at
    }
    oauth_accounts {
        uuid id PK
        uuid user_id FK
        text provider "github"
        text provider_user_id
        text login
        timestamp created_at
    }
    folders {
        uuid id PK
        text name
        uuid owner_id FK
        uuid parent_id FK "NULL = racine"
        timestamp trashed_at "NULL = actif"
        timestamp created_at
        timestamp updated_at
    }
    files {
        uuid id PK
        text name
        text mime_type
        bigint size
        text storage_key UK "nom du fichier sur le volume"
        uuid owner_id FK
        uuid folder_id FK "NULL = racine"
        timestamp trashed_at "NULL = actif"
        timestamp created_at
        timestamp updated_at
    }
```

*Version image du schéma : [images/schema-bdd.png](images/schema-bdd.png).*

Les relations `folders → folders` et `folders → files` sont facultatives des deux côtés : un élément sans parent est à la racine.

Contraintes et index :

- `users.email` unique ; `oauth_accounts (provider, provider_user_id)` unique ; `oauth_accounts (user_id, provider)` unique (un compte GitHub par utilisateur).
- `folders.parent_id` → `folders.id` et `files.folder_id` → `folders.id` avec `ON DELETE CASCADE` : supprimer définitivement un dossier supprime tout son sous-arbre.
- Index `(owner_id, parent_id)`, `(owner_id, folder_id)` et `(owner_id, trashed_at)` pour l'affichage d'un dossier et de la corbeille.

Règles de gestion :

- **Quota** : `quota_bytes` vaut 30 Go par défaut (`USER_QUOTA_GB`). Il est fixé à la création du compte ; changer la variable ne modifie pas les comptes existants.
- **Espace utilisé** = somme des tailles des fichiers de l'utilisateur, **y compris ceux de la corbeille** (ils occupent encore le disque). Il est calculé à la demande, il n'y a donc pas de compteur à resynchroniser.
- **Corbeille** : mettre un dossier à la corbeille renseigne `trashed_at` sur le dossier et tout son contenu avec **le même horodatage**. La restauration remet en place exactement ce qui a été supprimé avec lui. Seuls les éléments dont le parent n'est pas lui-même dans la corbeille sont listés.
- **Noms** : deux éléments actifs d'un même dossier ne peuvent pas avoir le même nom (sans tenir compte de la casse). À l'import ou à la restauration, un nom déjà pris devient automatiquement `nom (1).ext`. Un nom fait au plus 255 caractères.

Le SQL complet est dans `backend/prisma/migrations/`.

---

## 5. API REST

### Conventions

- Base : `/api`. Format : JSON (sauf upload en `multipart/form-data` et téléchargements).
- Authentification : cookie de session `supcloud_session` (posé par `login`, `register` ou le retour OAuth). Colonne **Auth** des tableaux : ✔ = cookie de session requis, sinon `401 UNAUTHORIZED`.
- Toute requête qui modifie des données (`POST`, `PATCH`, `PUT`, `DELETE`) doit porter l'en-tête `X-Requested-With: SUPCloud` (protection CSRF), sinon `403 FORBIDDEN`.
- Codes de succès : `200` (lecture, modification), `201` (création), `204` (sans contenu : suppression, déconnexion…).
- Erreurs : `{"error": {"code": "NAME_TAKEN", "message": "..."}}`.

| HTTP | Codes d'erreur |
|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_NAME`, `INVALID_MOVE`, `NO_FILES`, `WRONG_PASSWORD`, `LAST_LOGIN_METHOD`, `PARENT_TRASHED`, `OAUTH_FAILED`, `OAUTH_NO_EMAIL` |
| 401 | `UNAUTHORIZED` (non connecté, session expirée ou identifiants incorrects) |
| 403 | `FORBIDDEN` (en-tête CSRF manquant) |
| 404 | `NOT_FOUND` (élément inexistant ou appartenant à un autre utilisateur) |
| 409 | `NAME_TAKEN`, `EMAIL_TAKEN`, `OAUTH_ALREADY_LINKED`, `OAUTH_EMAIL_IN_USE` |
| 413 | `QUOTA_EXCEEDED` |
| 415 | `NO_PREVIEW` (type de fichier sans aperçu) |
| 429 | `TOO_MANY_REQUESTS` (limite de tentatives de connexion) |
| 500 | `INTERNAL_ERROR` |
| 502 | `OAUTH_PROVIDER_ERROR` (GitHub injoignable) |

Pour le parcours OAuth, qui se fait par redirections, l'erreur est transmise dans l'URL de la page de connexion ou des paramètres (`?error=oauth_email_in_use`, par exemple).

### Santé

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | | `200 {"status": "ok"}`. Utilisé par le healthcheck Docker. |

### Authentification — `/api/auth`

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | | Inscription `{email, name, password}` → `201` profil + cookie de session. Limité à 20 tentatives / 15 min. |
| `POST` | `/auth/login` | | Connexion `{email, password}` → profil + cookie. Limité à 20 tentatives / 15 min. |
| `POST` | `/auth/logout` | | Déconnexion (supprime le cookie) → `204`. |
| `GET` | `/auth/me` | ✔ | Profil de l'utilisateur connecté (avec l'utilisation du stockage). |
| `GET` | `/auth/providers` | | Fournisseurs OAuth configurés : `{"providers": ["github"]}`. |
| `GET` | `/auth/github` | | Redirige vers GitHub (`?mode=link` pour associer depuis les paramètres). |
| `GET` | `/auth/github/callback` | | Retour OAuth : connexion, création de compte ou association, puis redirection. |
| `DELETE` | `/auth/github` | ✔ | Dissocie le compte GitHub → `204` (refusé si aucun mot de passe n'est défini). |

### Utilisateur — `/api/users`

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/users/me` | ✔ | Profil. |
| `PATCH` | `/users/me` | ✔ | Modifier le nom `{name}`. |
| `GET` | `/users/me/storage` | ✔ | `{usedBytes, quotaBytes, remainingBytes}`. |
| `PUT` | `/users/me/password` | ✔ | `{currentPassword?, newPassword}` → `204`. Invalide les autres sessions. |

### Dossiers — `/api/folders`

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/folders` | ✔ | Liste à plat de tous les dossiers actifs (pour le sélecteur « Déplacer vers »). |
| `GET` | `/folders/root` | ✔ | Contenu de la racine. |
| `GET` | `/folders/:id` | ✔ | Contenu d'un dossier : `{folder, path, folders, files}` (`path` = fil d'Ariane). |
| `POST` | `/folders` | ✔ | Créer `{name, parentId?}` → `201`. |
| `PATCH` | `/folders/:id` | ✔ | Renommer `{name}` ou déplacer `{parentId}`. `parentId` est le dossier de destination (`null` = racine). |
| `DELETE` | `/folders/:id` | ✔ | Mettre à la corbeille (avec tout le contenu) → `204`. |
| `GET` | `/folders/:id/zip` | ✔ | Télécharger le dossier en ZIP, compressé à la volée (`/folders/root/zip` pour tout l'espace). |

### Fichiers — `/api/files`

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `POST` | `/files?folderId=:id` | ✔ | Upload multipart, champ `files` (1 à 100 fichiers par requête ; sans `folderId` : racine) → `201 {files: [...]}`. Tout ou rien : en cas d'erreur, aucun fichier du lot n'est enregistré. `413 QUOTA_EXCEEDED` si le quota est dépassé. |
| `GET` | `/files/:id` | ✔ | Métadonnées. |
| `PATCH` | `/files/:id` | ✔ | Renommer `{name}` ou déplacer `{parentId}` (dossier de destination, `null` = racine). |
| `DELETE` | `/files/:id` | ✔ | Mettre à la corbeille → `204`. |
| `GET` | `/files/:id/download` | ✔ | Téléchargement (`Content-Disposition: attachment`). |
| `GET` | `/files/:id/content` | ✔ | Contenu affiché dans la visionneuse (images, vidéos, texte, Markdown, PDF). Gère les requêtes `Range` (avance rapide dans les vidéos). `415 NO_PREVIEW` pour les autres types. |

### Corbeille — `/api/trash`

| Méthode | Route | Auth | Description |
|---|---|---|---|
| `GET` | `/trash` | ✔ | Éléments de la corbeille `{folders, files}`. |
| `POST` | `/trash/files/:id/restore` | ✔ | Restaurer un fichier. |
| `POST` | `/trash/folders/:id/restore` | ✔ | Restaurer un dossier et son contenu. |
| `DELETE` | `/trash/files/:id` | ✔ | Supprimer définitivement un fichier (métadonnées et fichier sur disque) → `204`. |
| `DELETE` | `/trash/folders/:id` | ✔ | Supprimer définitivement un dossier et son sous-arbre → `204`. |
| `DELETE` | `/trash` | ✔ | Vider la corbeille → `204`. |

### Exemples

```bash
# Inscription (le cookie est enregistré dans jar.txt)
curl -c jar.txt -H 'X-Requested-With: SUPCloud' -H 'Content-Type: application/json' \
     -d '{"email":"alice@example.com","name":"Alice","password":"motdepasse"}' \
     http://localhost:8080/api/auth/register

# Upload de deux fichiers à la racine
curl -b jar.txt -H 'X-Requested-With: SUPCloud' \
     -F files=@rapport.pdf -F files=@photo.jpg http://localhost:8080/api/files

# Contenu d'un dossier
curl -b jar.txt http://localhost:8080/api/folders/7d0f…
```

Réponse de `GET /api/folders/:id` :

```json
{
  "folder": { "id": "7d0f…", "name": "Docker", "parentId": "3a91…", "createdAt": "2026-12-13T17:57:12.000Z", "updatedAt": "2026-12-13T17:57:12.000Z", "trashedAt": null },
  "path": [
    { "id": "3a91…", "name": "Cours" },
    { "id": "7d0f…", "name": "Docker" }
  ],
  "folders": [],
  "files": [
    { "id": "c2e4…", "name": "notes-docker.md", "size": 455, "mimeType": "text/markdown", "previewType": "markdown", "folderId": "7d0f…", "createdAt": "…", "updatedAt": "…", "trashedAt": null }
  ]
}
```

---

## 6. Stockage des fichiers

- Les fichiers ne sont **jamais** stockés en base : seules leurs métadonnées le sont.
- Le contenu est écrit sur le volume `uploads` sous `/data/files/<id utilisateur>/<storage_key>`, où `storage_key` est un UUID aléatoire. Le nom d'origine n'apparaît pas sur le disque, ce qui évite tout problème de caractères spéciaux ou de traversée de chemin, et un renommage ou un déplacement ne touche que la base.
- **Upload** : le flux multipart est écrit dans `/data/tmp` au fil de la réception. Le quota est vérifié à trois moments :
  1. avant la réception, sur la taille annoncée (`Content-Length`) ;
  2. pendant la réception : les octets de toute la requête sont comptés et l'upload est interrompu dès que l'espace restant est dépassé (y compris pour les requêtes envoyées par blocs, sans taille annoncée) ;
  3. à l'enregistrement, dans une transaction qui verrouille la ligne de l'utilisateur (`SELECT … FOR UPDATE`) : deux imports en parallèle s'attendent et ne peuvent pas dépasser le quota ensemble.

  Les noms sont tous validés avant d'enregistrer quoi que ce soit, puis chaque fichier est déplacé dans le stockage (simple renommage) et ses métadonnées sont créées. Un lot est enregistré entièrement ou pas du tout ; en cas d'erreur, les fichiers temporaires et déjà déplacés sont supprimés.
- **ZIP** : l'arborescence est lue en base, puis chaque fichier est ajouté au flux `archiver` relié directement à la réponse HTTP. Rien n'est écrit sur le disque, et l'archive est interrompue si le client se déconnecte. Les éléments de la corbeille sont exclus.
- **Type MIME** : déduit de l'extension côté serveur ; le type envoyé par le navigateur n'est pas pris en compte.

---

## 7. Sécurité

| Mesure | Détail |
|---|---|
| Mots de passe | Hachage bcryptjs (12 tours), jamais renvoyé par l'API ni journalisé. Durée de réponse identique, que le compte existe ou non. |
| Sessions | JWT signé (HS256) dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en HTTPS, valable 7 jours. Une version de jeton stockée en base permet d'invalider toutes les sessions après un changement de mot de passe. La déconnexion supprime le cookie du navigateur. |
| CSRF | Cookies `SameSite=Lax` + en-tête `X-Requested-With` obligatoire sur les requêtes qui modifient des données (un formulaire tiers ne peut pas l'ajouter). |
| OAuth2 | Paramètre `state` aléatoire signé et à durée limitée (10 min), vérifié au retour. Un compte GitHub n'est rattaché qu'au compte SUPCloud auquel il a été lié, ou crée un nouveau compte. Il n'est **jamais** rattaché automatiquement à un compte existant ayant la même adresse e-mail : les adresses ne sont pas vérifiées à l'inscription, quelqu'un aurait pu créer ce compte à la place de son propriétaire. Celui-ci se connecte avec son mot de passe et associe GitHub depuis les paramètres. |
| Cloisonnement | Toutes les requêtes filtrent sur `owner_id` : un identifiant appartenant à un autre utilisateur renvoie `404`. |
| Entrées | Validation Zod ; noms de fichiers sans `/`, `\` ni caractères de contrôle, 255 caractères au plus ; identifiants vérifiés au format UUID ; requêtes SQL paramétrées uniquement. |
| Aperçu | Seuls les types prévus sont servis en ligne, avec un `Content-Type` fixé par le serveur et `X-Content-Type-Options: nosniff`. Ils reçoivent une CSP `sandbox` (aucun script exécutable), **sauf les PDF**, servis sans CSP pour que la visionneuse PDF intégrée du navigateur puisse s'afficher. Les fichiers HTML ou SVG ne sont jamais affichés, seulement téléchargés. Le Markdown est converti en HTML puis assaini par DOMPurify. |
| En-têtes | Helmet sur l'API, Content-Security-Policy stricte sur l'interface (nginx). |
| Brute force | Limitation à 20 tentatives par 15 minutes et par adresse IP sur la connexion et l'inscription. |
| Secrets | Aucun secret dans le dépôt : mot de passe de la base et clé JWT générés au premier lancement, chacun dans un volume monté seulement là où il sert ; secrets GitHub dans `.env` (ignoré par Git). |
| Conteneurs | Backend (utilisateur `node`) et frontend (utilisateur `nginx`) tournent sans les droits root. La base est sur un réseau interne, inaccessible depuis le frontend et sans accès à Internet. |

---

## 8. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | Le port 8080 est déjà utilisé. | Choisir un autre port : `HTTP_PORT=8090` dans `.env`, et mettre `PUBLIC_URL` à jour. |
| `env_file … required` ou erreur de syntaxe à la lecture de `docker-compose.yml` | Docker Compose trop ancien. | Installer Docker Compose v2.24 ou plus récent. |
| La page affiche `502 Bad Gateway` | Le backend démarre encore ou a planté. | `docker compose ps` puis `docker compose logs backend`. Au premier lancement, attendre la fin des migrations. |
| Le backend redémarre en boucle avec une erreur d'authentification PostgreSQL | Le volume `db-secret` a été supprimé alors que `db-data` existe encore : un nouveau mot de passe a été généré. | Supprimer les deux volumes ensemble (`docker compose down -v`, **efface les données**) ou restaurer une sauvegarde. |
| GitHub affiche « The redirect_uri is not associated with this application » | L'URL de retour déclarée sur GitHub ne correspond pas à `PUBLIC_URL`. | Mettre la *callback URL* de l'application GitHub à `PUBLIC_URL/api/auth/github/callback`, à l'identique (protocole, adresse, port). |
| « Un compte SUPCloud utilise déjà cette adresse e-mail » à la connexion GitHub | Un compte avec mot de passe existe déjà pour cet e-mail. | Se connecter avec le mot de passe, puis **Paramètres → Connexions → Associer**. |
| Le bouton « Continuer avec GitHub » n'apparaît pas | `GITHUB_CLIENT_ID` ou `GITHUB_CLIENT_SECRET` vide. | Compléter `.env` puis `docker compose up -d backend`. |
| Les utilisateurs sont déconnectés après une réinstallation | La clé JWT (volume `app-secret`) a été régénérée. | Comportement normal : se reconnecter. |

### Docker dans un conteneur LXC (Proxmox)

Sur un hôte Proxmox où `lxc-pve` est en version 6.0.4, les versions récentes de `containerd.io` (2.x) empêchent `docker run` de démarrer (`open sysctl net.ipv4.ip_unprivileged_port_start ... permission denied`). Le conteneur de démonstration utilise `containerd.io` 1.7.28 et `docker-ce` 28.5.2, figés avec `apt-mark hold`. Le conteneur LXC doit avoir les options `nesting=1,keyctl=1`.

---

## 9. Développement local

Sans Docker pour l'application, avec Node.js 22. La base peut tourner dans un conteneur :

```bash
docker run -d --name supcloud-dev-db -p 5432:5432 \
  -e POSTGRES_USER=supcloud -e POSTGRES_PASSWORD=dev -e POSTGRES_DB=supcloud postgres:17-alpine
```

```bash
# Backend
cd backend
npm install
export DATABASE_URL=postgresql://supcloud:dev@localhost:5432/supcloud
export JWT_SECRET=$(openssl rand -hex 32)
export DATA_DIR=./data
npx prisma migrate deploy
npm run dev            # http://localhost:4000

# Frontend (dans un autre terminal)
cd frontend
npm install
npm run dev            # http://localhost:5173, /api est relayé vers le port 4000
```

Le mot de passe `dev` ne sert qu'à cette base locale. Pour modifier le schéma : éditer `backend/prisma/schema.prisma`, puis lancer `npx prisma migrate dev --name <description>`.
