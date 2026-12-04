# Gundam Assemble — Online

Version navigateur du jeu de plateau *Gundam Assemble* (build Beta15 RC) : 1 joueur contre l'IA (modes Normal / Hard) ou 2 joueurs en hot-seat sur le même écran.

Le jeu est entièrement statique (HTML + JavaScript vanilla, aucune dépendance, aucun build) : il suffit de servir les fichiers via un serveur HTTP.

## Structure

| Fichier / dossier | Rôle |
|---|---|
| `index.html` | Point d'entrée (écran titre, sélection des équipes, plateau) |
| `game.js` | UI, rendu du plateau, déroulement des tours |
| `engine.js` | Moteur de règles (setup, déplacement, combat, dégâts…) |
| `ai.js` | IA adverse |
| `data.js` | Données : unités, cartes Tactic, scénarios |
| `card-download.js` | Bouton « DOWNLOAD ASSETS » : génère un ZIP des cartes côté navigateur |
| `styles.css` | Styles |
| `assets/` | Images (cartes, tokens, icônes, scénarios), sons, notes de version (`assets/README.txt`) |
| `tests/` | Tests de non-régression (Node.js) |

## Lancer en local avec Docker

```bash
docker compose up -d --build
```

Puis ouvrir <http://localhost:8080>.

Pour changer le port :

```bash
GAONLINE_PORT=9000 docker compose up -d --build
```

Arrêter :

```bash
docker compose down
```

Après une modification du code, relancer `docker compose up -d --build` (les fichiers sont copiés dans l'image, pas montés).

## Lancer sans Docker

N'importe quel serveur statique fait l'affaire, par exemple :

```bash
python3 -m http.server 8080
```

Ouvrir directement `index.html` en `file://` fonctionne pour jouer, mais le bouton « DOWNLOAD ASSETS » nécessite un vrai serveur HTTP (il utilise `fetch`).

## Tests

Les tests de non-régression tournent sous Node.js :

```bash
node tests/regressions.test.js
```

Sans Node installé localement :

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine node tests/regressions.test.js
```
