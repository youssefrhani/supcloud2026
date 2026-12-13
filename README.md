# SUPCloud

Application web de stockage de fichiers en ligne : chaque utilisateur dispose de 30 Go pour importer, organiser, prévisualiser et télécharger ses fichiers.

Dépôt Git (historique complet) : https://github.com/youssefrhani/supcloud2026

![Mes fichiers](docs/images/mes-fichiers.png)

## Fonctionnalités

- Inscription et connexion par e-mail (mots de passe hachés avec bcryptjs) ou avec **GitHub (OAuth2)**
- Quota de 30 Go par utilisateur, espace utilisé et restant affichés en permanence
- Dossiers : création, renommage, déplacement (glisser-déposer ou sélecteur), téléchargement en **ZIP généré à la volée**
- Fichiers : import multiple avec **barre de progression**, glisser-déposer depuis l'ordinateur, téléchargement, renommage, déplacement
- **Corbeille** : restauration ou suppression définitive, vidage complet
- **Visionneuse intégrée** : images, vidéos (MP4/WebM), texte, Markdown, PDF
- Paramètres : nom, mot de passe, association/dissociation du compte GitHub
- Interface responsive (ordinateur et mobile)

## Architecture

| Service | Technologie | Rôle |
|---|---|---|
| `frontend` | React 19, Vite, nginx | Interface web, relaie `/api` vers le backend |
| `backend` | Node.js 22, Express 5, TypeScript, Prisma | API REST JSON, toute la logique métier |
| `db` | PostgreSQL 17 | Métadonnées (utilisateurs, dossiers, fichiers) |

Les fichiers sont stockés sur un volume Docker, jamais en base. La base est sur un réseau Docker interne, joignable uniquement par le backend, et chaque service a un healthcheck.

## Démarrage

```bash
git clone https://github.com/youssefrhani/supcloud2026.git supcloud
cd supcloud
docker compose up
```

Ouvrir ensuite http://localhost:8080. Prérequis : Docker avec Docker Compose v2.24 ou plus récent.

Aucune configuration n'est nécessaire : les secrets (mot de passe de la base, clé JWT) sont générés au premier lancement. Pour activer la connexion GitHub ou changer le port, copier `.env.example` en `.env` (voir la documentation technique).

## Documentation

- [Documentation technique](docs/documentation-technique.md) ([PDF](docs/documentation-technique.pdf)) : choix technologiques, déploiement, schéma de la base, API
- [Manuel utilisateur](docs/manuel-utilisateur.md) ([PDF](docs/manuel-utilisateur.pdf))

## Structure du dépôt

```
.
├── docker-compose.yml
├── .env.example
├── backend/            API REST (Express + Prisma)
│   ├── prisma/         schéma et migrations SQL
│   └── src/
├── frontend/           client web (React)
│   └── src/
└── docs/               documentation technique et manuel utilisateur
```
