# SUPCloud — Documentation technique

## Sommaire

1. [Architecture](#1-architecture)
2. [Choix technologiques](#2-choix-technologiques)
3. [Guide de déploiement](#3-guide-de-déploiement)
4. [Schéma de la base de données](#4-schéma-de-la-base-de-données)
5. [API REST](#5-api-rest)
6. [Stockage des fichiers](#6-stockage-des-fichiers)
7. [Sécurité](#7-sécurité)
8. [Développement local](#8-développement-local)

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

| Service    | Rôle |
|------------|------|
| `frontend` | Sert l'application React compilée (nginx) et relaie `/api/*` vers le backend. Aucune logique métier. |
| `backend`  | API REST JSON : authentification, quotas, arborescence, upload/téléchargement, corbeille, ZIP, prévisualisation. |
| `db`       | PostgreSQL : métadonnées uniquement (utilisateurs, comptes OAuth, dossiers, fichiers). |
| `secrets`  | Conteneur d'initialisation : génère au premier démarrage le mot de passe de la base et la clé de signature JWT dans un volume, puis s'arrête. |

Le navigateur ne parle qu'au conteneur `frontend` : l'API est servie sur la même origine (`/api`), ce qui permet d'utiliser des cookies `SameSite` sans configuration CORS.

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
| Langage | **TypeScript** (front et back) | Un seul langage sur toute la stack, typage statique qui détecte les erreurs à la compilation, types partagés de manière cohérente entre l'API et le client. |
| Backend | **Node.js 22 + Express 5** | Modèle d'E/S non bloquant adapté aux transferts de fichiers en streaming (upload, téléchargement, ZIP à la volée). Express 5 est léger, très répandu, et gère nativement les erreurs des handlers `async`. |
| ORM | **Prisma 6** | Schéma déclaratif lisible, client typé généré, migrations SQL versionnées et appliquées automatiquement au démarrage (`prisma migrate deploy`). |
| Base de données | **PostgreSQL 17** | Base relationnelle robuste et transactionnelle : l'arborescence (dossiers/fichiers/utilisateurs) est naturellement relationnelle, avec des clés étrangères et des suppressions en cascade. Les requêtes récursives (`WITH RECURSIVE`) parcourent un sous-arbre en une seule requête. |
| Validation | **Zod** | Validation déclarative des corps de requête avec des messages d'erreur clairs. |
| Upload | **Multer** | Réception multipart en streaming directement sur disque (pas de fichier entier en mémoire), avec limite de taille dynamique (quota restant). |
| ZIP | **archiver** | Compression en flux : l'archive est produite pendant le téléchargement, sans fichier temporaire. |
| Mots de passe | **bcrypt** (12 tours) | Algorithme de hachage lent et salé, standard pour le stockage de mots de passe. |
| Sessions | **JWT** dans un cookie `httpOnly` | API sans état côté serveur (scalable horizontalement), cookie inaccessible au JavaScript (protection contre le vol de session par XSS). |
| Frontend | **React 19 + Vite + React Router** | Framework moderne à composants, large écosystème ; Vite offre un build rapide et optimisé. |
| Icônes / rendu | **lucide-react**, **marked** + **DOMPurify** | Icônes légères ; rendu Markdown avec assainissement du HTML pour l'aperçu. |
| Serveur web | **nginx** | Sert les fichiers statiques et fait office de reverse proxy vers l'API, avec streaming des uploads et des téléchargements. |
| Conteneurs | **Docker Compose** | Lancement de toute la stack avec une seule commande, volumes persistants. |

---

## 3. Guide de déploiement

### Prérequis

- Docker Engine 24+ avec le plugin Docker Compose v2 (`docker compose version`).
- Ports : 8080 libre (modifiable).

### Lancement

```bash
git clone <url-du-depot> supcloud
cd supcloud
docker compose up
```

L'application est disponible sur **http://localhost:8080** (ou `http://<ip-du-serveur>:8080`).

Au premier démarrage :

1. le service `secrets` génère un mot de passe PostgreSQL et une clé JWT aléatoires (volume `secrets`) ;
2. PostgreSQL s'initialise ;
3. le backend applique les migrations de la base puis démarre ;
4. nginx sert l'interface et relaie l'API.

Aucun fichier `.env` n'est nécessaire pour démarrer. Pour lancer en arrière-plan : `docker compose up -d`.

### Configuration (optionnelle)

Copier `.env.example` en `.env` et adapter :

| Variable | Défaut | Description |
|---|---|---|
| `HTTP_PORT` | `8080` | Port publié pour l'interface web. |
| `PUBLIC_URL` | `http://localhost:8080` | URL publique de l'application, utilisée pour l'URL de retour OAuth. |
| `COOKIE_SECURE` | `false` | `true` si l'application est servie en HTTPS (cookies `Secure` + HSTS). |
| `GITHUB_CLIENT_ID` | vide | Identifiant de l'application OAuth GitHub. |
| `GITHUB_CLIENT_SECRET` | vide | Secret de l'application OAuth GitHub. |
| `USER_QUOTA_GB` | `30` | Quota attribué aux nouveaux comptes (à ajouter dans `.env` si besoin). |

Le fichier `.env` est exclu du dépôt Git (`.gitignore`).

### Activer la connexion GitHub (OAuth2)

1. Sur GitHub : **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Renseigner :
   - *Homepage URL* : la valeur de `PUBLIC_URL`, par exemple `http://192.168.10.170:8080` ;
   - *Authorization callback URL* : `PUBLIC_URL` suivi de `/api/auth/github/callback`.
3. Générer un *client secret*, puis compléter `.env` :
   ```env
   PUBLIC_URL=http://192.168.10.170:8080
   GITHUB_CLIENT_ID=<client id>
   GITHUB_CLIENT_SECRET=<client secret>
   ```
4. Redémarrer le backend : `docker compose up -d backend`.

Une **GitHub App** (identifiant commençant par `Iv`) fonctionne aussi : renseigner la même *Callback URL* et accorder la permission de compte *Email addresses* en lecture seule. Sans cette permission, SUPCloud utilise l'e-mail public du profil GitHub.

Le bouton « Continuer avec GitHub » apparaît alors sur les pages de connexion et d'inscription, et l'association devient possible depuis les paramètres.

### Persistance

| Volume | Contenu |
|---|---|
| `db-data` | Données PostgreSQL. |
| `uploads` | Fichiers des utilisateurs (`/data/files/<id utilisateur>/<clé>`). |
| `secrets` | Mot de passe de la base et clé JWT générés. |

Les données survivent à `docker compose down` / `up` et aux redémarrages. **`docker compose down -v` supprime les volumes, donc toutes les données.**

### Commandes utiles

```bash
docker compose ps                   # état des services
docker compose logs -f backend      # journaux de l'API
docker compose up -d --build        # reconstruire après une mise à jour du code
docker compose exec db psql -U supcloud   # console SQL
```

### Sauvegarde

```bash
docker compose exec -T db pg_dump -U supcloud supcloud > supcloud.sql
docker run --rm -v supcloud_uploads:/data -v "$PWD":/backup alpine tar czf /backup/uploads.tgz -C /data .
```

### Remarque : Docker dans un conteneur LXC (Proxmox)

Sur un hôte Proxmox où `lxc-pve` est en version 6.0.4, les versions récentes de `containerd.io` (2.x) empêchent `docker run` de démarrer (`open sysctl net.ipv4.ip_unprivileged_port_start ... permission denied`). Le conteneur de démonstration utilise `containerd.io` 1.7.28 et `docker-ce` 28.5.2, figés avec `apt-mark hold`. Le conteneur LXC doit avoir les options `nesting=1,keyctl=1`.

---

## 4. Schéma de la base de données

```mermaid
erDiagram
    users ||--o{ oauth_accounts : "possède"
    users ||--o{ folders : "possède"
    users ||--o{ files : "possède"
    folders ||--o{ folders : "contient"
    folders ||--o{ files : "contient"

    users {
        uuid id PK
        text email UK
        text name
        text password_hash "NULL si compte OAuth uniquement"
        int token_version "invalide les sessions"
        bigint quota_bytes "30 Go"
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

Contraintes et index :

- `users.email` unique ; `oauth_accounts (provider, provider_user_id)` unique ; `oauth_accounts (user_id, provider)` unique (un compte GitHub par utilisateur).
- `folders.parent_id` → `folders.id` et `files.folder_id` → `folders.id` avec `ON DELETE CASCADE` : supprimer définitivement un dossier supprime tout son sous-arbre.
- Index `(owner_id, parent_id)`, `(owner_id, folder_id)` et `(owner_id, trashed_at)` pour l'affichage d'un dossier et de la corbeille.

Règles de gestion :

- **Espace utilisé** = somme des tailles des fichiers de l'utilisateur, **y compris ceux de la corbeille** (ils occupent encore le disque). Il est calculé à la demande, il n'y a donc pas de compteur à resynchroniser.
- **Corbeille** : mettre un dossier à la corbeille renseigne `trashed_at` sur le dossier et tout son contenu avec **le même horodatage**. La restauration remet en place exactement ce qui a été supprimé avec lui. Seuls les éléments dont le parent n'est pas lui-même dans la corbeille sont listés.
- **Noms** : deux éléments actifs d'un même dossier ne peuvent pas avoir le même nom (sans tenir compte de la casse). À l'import ou à la restauration, un nom déjà pris devient automatiquement `nom (1).ext`.

Le SQL complet est dans `backend/prisma/migrations/`.

---

## 5. API REST

- Base : `/api`. Format : JSON (sauf upload en `multipart/form-data` et téléchargements).
- Authentification : cookie de session `supcloud_session` (posé par `login`, `register` ou le retour OAuth).
- Toute requête qui modifie des données (`POST`, `PATCH`, `PUT`, `DELETE`) doit porter l'en-tête `X-Requested-With: SUPCloud` (protection CSRF).
- Erreurs : `{"error": {"code": "NAME_TAKEN", "message": "..."}}` avec le code HTTP adapté (400, 401, 403, 404, 409, 413…).

### Authentification — `/api/auth`

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/auth/register` | Inscription `{email, name, password}` → profil + cookie de session. |
| `POST` | `/auth/login` | Connexion `{email, password}` → profil + cookie. Limité à 20 tentatives / 15 min. |
| `POST` | `/auth/logout` | Déconnexion (supprime le cookie). |
| `GET` | `/auth/me` | Profil de l'utilisateur connecté (avec l'utilisation du stockage). |
| `GET` | `/auth/providers` | Fournisseurs OAuth configurés : `{"providers": ["github"]}`. |
| `GET` | `/auth/github` | Redirige vers GitHub (`?mode=link` pour associer depuis les paramètres). |
| `GET` | `/auth/github/callback` | Retour OAuth : connexion, création de compte ou association. |
| `DELETE` | `/auth/github` | Dissocie le compte GitHub (refusé si aucun mot de passe n'est défini). |

### Utilisateur — `/api/users`

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/users/me` | Profil. |
| `PATCH` | `/users/me` | Modifier le nom `{name}`. |
| `GET` | `/users/me/storage` | `{usedBytes, quotaBytes, remainingBytes}`. |
| `PUT` | `/users/me/password` | `{currentPassword?, newPassword}`. Invalide les autres sessions. |

### Dossiers — `/api/folders`

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/folders` | Liste à plat de tous les dossiers actifs (pour le sélecteur « Déplacer vers »). |
| `GET` | `/folders/root` | Contenu de la racine. |
| `GET` | `/folders/:id` | Contenu d'un dossier : `{folder, path, folders, files}` (`path` = fil d'Ariane). |
| `POST` | `/folders` | Créer `{name, parentId?}`. |
| `PATCH` | `/folders/:id` | Renommer `{name}` et/ou déplacer `{parentId}` (`null` = racine). |
| `DELETE` | `/folders/:id` | Mettre à la corbeille (avec tout le contenu). |
| `GET` | `/folders/:id/zip` | Télécharger le dossier en ZIP, compressé à la volée (`/folders/root/zip` pour tout l'espace). |

### Fichiers — `/api/files`

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/files?folderId=:id` | Upload multipart, champ `files` (un ou plusieurs). Refusé en `413 QUOTA_EXCEEDED` si le quota est dépassé. |
| `GET` | `/files/:id` | Métadonnées. |
| `PATCH` | `/files/:id` | Renommer `{name}` et/ou déplacer `{parentId}`. |
| `DELETE` | `/files/:id` | Mettre à la corbeille. |
| `GET` | `/files/:id/download` | Téléchargement (`Content-Disposition: attachment`). |
| `GET` | `/files/:id/content` | Contenu affiché dans la visionneuse (images, vidéos, texte, Markdown, PDF). Gère les requêtes `Range` (avance rapide dans les vidéos). |

### Corbeille — `/api/trash`

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/trash` | Éléments de la corbeille `{folders, files}`. |
| `POST` | `/trash/files/:id/restore` | Restaurer un fichier. |
| `POST` | `/trash/folders/:id/restore` | Restaurer un dossier et son contenu. |
| `DELETE` | `/trash/files/:id` | Supprimer définitivement un fichier (métadonnées et fichier sur disque). |
| `DELETE` | `/trash/folders/:id` | Supprimer définitivement un dossier et son sous-arbre. |
| `DELETE` | `/trash` | Vider la corbeille. |

### Exemple

```bash
# Inscription (le cookie est enregistré dans jar.txt)
curl -c jar.txt -H 'X-Requested-With: SUPCloud' -H 'Content-Type: application/json' \
     -d '{"email":"alice@example.com","name":"Alice","password":"motdepasse"}' \
     http://localhost:8080/api/auth/register

# Upload de deux fichiers à la racine
curl -b jar.txt -H 'X-Requested-With: SUPCloud' \
     -F files=@rapport.pdf -F files=@photo.jpg http://localhost:8080/api/files
```

---

## 6. Stockage des fichiers

- Les fichiers ne sont **jamais** stockés en base : seules leurs métadonnées le sont.
- Le contenu est écrit sur le volume `uploads` sous `/data/files/<id utilisateur>/<storage_key>`, où `storage_key` est un UUID aléatoire. Le nom d'origine n'apparaît pas sur le disque, ce qui évite tout problème de caractères spéciaux ou de traversée de chemin, et un renommage ou un déplacement ne touche que la base.
- **Upload** : le flux multipart est écrit dans `/data/tmp` au fil de la réception. Le quota est vérifié trois fois : sur la taille annoncée avant réception, par une limite de taille pendant la réception, puis sur la taille réelle avant l'enregistrement. Le fichier est ensuite déplacé dans le stockage (simple renommage) et ses métadonnées sont créées. En cas d'erreur, les fichiers temporaires sont supprimés.
- **ZIP** : l'arborescence est lue en base, puis chaque fichier est ajouté au flux `archiver` relié directement à la réponse HTTP. Rien n'est écrit sur le disque, et l'archive est interrompue si le client se déconnecte.
- **Type MIME** : déduit de l'extension côté serveur ; le type envoyé par le navigateur n'est pas pris en compte.

---

## 7. Sécurité

| Mesure | Détail |
|---|---|
| Mots de passe | Hachage bcrypt (12 tours). Durée de réponse identique que le compte existe ou non (pas d'énumération des comptes). |
| Sessions | JWT signé (HS256) dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en HTTPS. Une version de jeton stockée en base permet d'invalider toutes les sessions après un changement de mot de passe. |
| CSRF | Cookies `SameSite=Lax` + en-tête `X-Requested-With` obligatoire sur les requêtes qui modifient des données (un formulaire tiers ne peut pas l'ajouter). |
| OAuth2 | Paramètre `state` aléatoire signé et à durée limitée (10 min), vérifié au retour. Rapprochement par identifiant GitHub, puis par e-mail **vérifié**. |
| Cloisonnement | Toutes les requêtes filtrent sur `owner_id` : un identifiant appartenant à un autre utilisateur renvoie `404`. |
| Entrées | Validation Zod ; noms de fichiers sans `/`, `\` ni caractères de contrôle ; identifiants vérifiés au format UUID. |
| Aperçu | Seuls les types prévus sont servis en ligne, avec un `Content-Type` fixé par le serveur, `X-Content-Type-Options: nosniff` et une CSP `sandbox` (aucun script exécutable). Le Markdown est converti en HTML puis assaini par DOMPurify. |
| En-têtes | Helmet sur l'API, Content-Security-Policy stricte sur l'interface (nginx). |
| Brute force | Limitation à 20 tentatives par 15 minutes sur la connexion et l'inscription. |
| Secrets | Aucun secret dans le dépôt : mot de passe de la base et clé JWT générés au premier lancement, secrets GitHub dans `.env` (ignoré par Git). Le conteneur backend tourne avec l'utilisateur non-root `node`. |

---

## 8. Développement local

Sans Docker, avec Node.js 22 et une base PostgreSQL :

```bash
# Backend
cd backend
npm install
export DATABASE_URL=postgresql://supcloud:<mot_de_passe>@localhost:5432/supcloud
export JWT_SECRET=$(openssl rand -hex 32)
npx prisma migrate deploy
npm run dev            # http://localhost:4000

# Frontend (dans un autre terminal)
cd frontend
npm install
npm run dev            # http://localhost:5173, /api est relayé vers le port 4000
```

Pour modifier le schéma : éditer `backend/prisma/schema.prisma`, puis lancer `npx prisma migrate dev --name <description>`.
