# Gundam Assemble — Online

Français · [English version](README.en.md)

Version navigateur du jeu de plateau *Gundam Assemble* (build Beta15 RC) : 1 joueur contre l'IA (Normale ou Difficile), ou 2 joueurs sur le même écran ou en ligne. Équipes toutes faites, équipe libre ou draft d'Unités ; scénarios officiels ou cartes aléatoires ; jouable hors ligne une fois installé.

Cette version est **traduite en français** (branche `fr`) : interface, journal de combat, vocabulaire de jeu et texte des cartes. Les images des cartes officielles sont en anglais, celles des équipes non officielles et de démo en thaï ; le texte traduit de chaque carte s'affiche dans un encadré à côté de l'image.

Le jeu est en HTML + JavaScript vanilla, sans dépendance ni build. `server.js` (Node, sans dépendance non plus) sert les fichiers et relaie les parties en ligne ; un simple serveur statique suffit pour jouer seul ou sur le même écran.

## Structure

| Fichier / dossier | Rôle |
|---|---|
| `index.html` | Point d'entrée (écran titre, sélection des équipes, plateau) |
| `game.js` | UI, rendu du plateau, déroulement des tours |
| `engine.js` | Moteur de règles (setup, déplacement, combat, dégâts…) |
| `ai.js` | IA adverse |
| `data.js` | Données : unités, cartes Tactique, scénarios |
| `mapgen.js` | Générateur de cartes aléatoires |
| `qr.js` | QR code du lien d'invitation en ligne (sans dépendance) |
| `server.js` | Serveur Node sans dépendance : sert le jeu et relaie les parties en ligne (WebSocket `/ws`) |
| `sw.js`, `manifest.webmanifest` | Application installable (PWA) et cache hors ligne |
| `card-download.js` | ZIP de toutes les cartes, généré dans le navigateur (bouton du bas de la galerie « CARTES ») |
| `styles.css` | Styles |
| `assets/` | Images (cartes, tokens, icônes, scénarios), sons |
| `tests/` | Tests de non-régression, parties automatiques, rapport d'équilibrage (Node.js) |
| `.github/workflows/ci.yml` | CI : syntaxe, tests et quelques parties IA contre IA à chaque push |

## Scénarios

| Scénario | Origine | Particularité |
|---|---|---|
| Sleeping Leviathan | Starter Set 01 | Contrôle d'Objectifs (5/5/8/8 PV) |
| Azure Fang | Starter Set 01 | Drapeaux à ramasser, eau |
| Operation Lockdown | Deluxe Set 01 | Contrôle d'Objectifs (8/5/5/5 PV), terrain infranchissable |
| Operation Gravedigger | Deluxe Set 01 | Objectifs (5/8/8 PV), Minovsky Particles, Fusion Charges |
| Operation Star One | Deluxe Set 01 (épisode) | 5 contre 5, assaut d'A Baoa Qu : Objectifs 5/5/5/8 PV + point d'observation (5 PV, Sprint +1), poste de commandement de Kycilia, échouage de la White Base, capsules d'évacuation, duel de Newtypes, 3 cartes propres par camp |
| Operation Ghost Colony | Deluxe Set 01 | 5 contre 5, plateau 19 × 18, vaisseaux à la place des Bases, silos (5/5/8/8 PV), tours de commandement (Force +1 par tour occupée) |

Un scénario est une entrée de `maps` dans `data.js` (coordonnées des jetons, niveaux, eau, `impassable`), plus un bouton dans `index.html` et un aperçu dans `assets/scenarios/`. Les fiches officielles servant de référence se rangent dans `docs/` (ignoré par git).

## Cartes aléatoires

Dans le choix du terrain, « Carte aléatoire » génère un plateau de 15 × 13 cases (`mapgen.js`) à partir d'un numéro : la même graine redonne toujours la même carte, ce qui permet de la rejouer ou de la partager (« ↻ Autre carte » ou saisie du numéro). On ne dessine qu'une moitié du plateau ; l'autre est son image par rotation de 180° autour du centre, donc les deux camps ont exactement la même carte. Quatre thèmes : Hauteurs, Lacs, Ruines (piliers infranchissables), Nébuleuse Minovsky. Le mode de jeu et le décor sont aussi tirés au sort à partir du numéro : contrôle de zone (règles de Sleeping Leviathan), ravitaillement (caisses d'Azure Fang), Fusion Charges (Objectif central et caches de Gravedigger) ou tours de commandement (Ghost Colony) ; décor terre, espace (palette de Gravedigger) ou ville (palette de Lockdown). Caches et tours sont placées par paires symétriques et doivent être atteignables depuis chaque Base. Une carte n'est retenue que si chaque Base peut atteindre l'autre Base, tous les Objectifs et toutes les Garnisons, et qu'un relief coupe le centre. Règles de Sleeping Leviathan : 4 Objectifs (5, 5, 8 et 8 PV), 7 Garnisons par camp. Les sauvegardes et les parties en ligne régénèrent la carte à partir de son numéro.

Le bouton « 3 contre 3 / 5 contre 5 » de la tuile (jeu officiel seulement) passe au grand format : plateau de 19 × 18 cases comme Ghost Colony (colonnes impaires d'une case plus courtes), un vaisseau par camp à la place des Bases (colonne tirée au sort, celui de la Fédération est l'image de celui de Zeon), 10 Garnisons par camp, reliefs plus nombreux et distances agrandies. Les 4 modes et les 3 décors y sont aussi tirés au sort ; les équipes sont de 5 Unités et chacun choisit son vaisseau. Le numéro d'une carte 5 contre 5 (`random5-<n>`) est distinct de celui d'une carte 3 contre 3, et les cartes 3 contre 3 existantes sont inchangées. Sur 24 parties IA contre IA en 5 contre 5 aléatoire, toutes terminées, le camp bleu gagne 13 fois.

## Jeu officiel, non officiel et démo

Ordre des écrans : nombre de joueurs, puis le jeu, puis le terrain, puis les équipes. Le jeu :

- **Jeu officiel** : les boîtes Bandai (Starter Set, EX-01, EX-02, Deluxe Set, Paint Pack), cartes officielles en anglais, équipes toutes faites ou équipe libre. Seules ces Unités sont proposées en équipe libre (`builderOrder` dans `data.js`).
- **Non officiel** : les équipes Secret (EVA-01, Mazinger Z, Mechazawa) et GQX, créées par l'auteur du jeu d'origine avec des cartes maison en thaï (`unofficial: true` dans `teams`).
- **Format 3 contre 3 ou 5 contre 5** : c'est le terrain qui le fixe. Les scénarios 5 contre 5 (Operation Star One, Operation Ghost Colony, jeu officiel seulement) demandent des équipes de 5 Unités (équipe libre, ou un camp du coffret Deluxe : ses 5 Unités sont prises directement, avec un paquet légal tiré au sort) avec un vaisseau par camp ; pas de draft dans ce format.
- **Tournoi · Challenger Cup** (guide officiel du jeu organisé v1.0.1, § 6.7.4) : chaque joueur compose un réservoir de 4 Unités et 12 cartes Tactique, puis choisit en secret 3 Unités et 9 cartes légales pour elles, en voyant le réservoir adverse ; les deux choix sont révélés ensemble. Terrains 3 contre 3 seulement. Contre l'IA (elle choisit seule, sans voir votre choix), sur un même écran (on se passe l'appareil) ou en ligne (l'invité choisit sur son appareil, messages `cc-select` / `cc-pick` / `cc-done`). Équipes enregistrées sous `cc-fed` / `cc-zeon`.
- **Démo** : les deux équipes Fédération / Zeon du set de démonstration d'origine (cartes `DM01`, en thaï, `demo: true`). Bandai a ensuite changé le nom et l'effet de ces cartes, parfois en gardant l'illustration, donc elles ne sont pas interchangeables avec les cartes finales.

## Aides en partie

- **Chances d'attaque** : en choisissant la cible d'une attaque, chaque cible légale affiche les Dégâts attendus après Boucliers et la probabilité de la détruire (`≈2,1 · 35%`). C'est le même calcul que l'IA (`attackOutcomeStats`, ai.js) : Précision, critiques, Fracture et Boucliers compris.
- **Carte des menaces** (bouton « ⚠ MENACES » à côté de « LIGNE DE VUE ») : hachure en rouge les cases que les Unités ennemies peuvent attaquer à leur prochaine Activation (Avancée puis attaque, Portée et ligne de vue comprises).
- **Revanche** (écran de fin, contre l'IA ou sur un même écran) : rejoue la même carte avec les mêmes équipes, ou en échangeant les camps. Un défi du jour rejoué sans échanger compte comme un nouvel essai.

## Défi du jour et succès

- **Défi du jour** (après « 1 JOUEUR ») : une carte aléatoire et deux équipes libres de 3 Unités officielles, avec leurs paquets, tirées au sort à partir de la date. Elles sont donc les mêmes pour tout le monde ce jour-là, contre l'IA Difficile. Le dimanche, le défi passe en 5 contre 5 : carte aléatoire 5 contre 5, un camp du coffret Deluxe Set 01 contre l'autre (camp du joueur tiré au sort), chacun avec son vaisseau. Le meilleur résultat du jour et le nombre d'essais sont gardés dans le navigateur (`ga.daily.v1`) et rappelés sur le bouton, en fin de partie et dans les Statistiques.
- **Succès** : 20 objectifs, par exemple battre la Difficile, gagner sans perdre d'Unité, gagner sur les 4 scénarios officiels, avec chaque équipe officielle, après un draft, réussir des défis du jour… Ils se débloquent en fin de partie (`ga.achievements.v1`) et sont affichés dans les Statistiques. Les parties enregistrées avant leur ajout comptent aussi.

## Draft d'Unités

Option « DRAFT » au choix de l'équipe adverse (1 joueur, 2 joueurs sur le même écran ou en ligne) : les Unités des deux équipes choisies sont mises en commun, puis piochées à tour de rôle dans l'ordre J1, J2, J2, J1, J1, J2, jusqu'à 3 Unités chacun. Toucher une Unité affiche sa carte avec un bouton « Prendre ». Contre l'IA, elle pioche pour son camp (Unité la plus forte selon PV, HP et Force). En ligne, l'hôte choisit les deux équipes, puis chacun pioche sur son appareil : l'hôte fait tourner le draft, envoie son état à l'invité à chaque choix et vérifie ses choix ; si l'invité n'est pas encore là (ou se reconnecte), le draft l'attend et lui renvoie l'état complet. Les équipes draftées sont enregistrées à part (`draft-fed` / `draft-zeon`), sans toucher aux équipes libres dont elles viennent ; chaque paquet Tactique de 9 cartes reprend les Signatures de ses Unités, puis les cartes de son équipe d'origine encore jouables, et se complète comme une équipe libre.

## Équipe libre

Le choix d'équipe propose « Composer son équipe », selon les règles officielles (livret p. 39-40) :

- **3 Unités au choix** parmi les boîtes officielles, sans doublon — sauf les Unités *Mass Produced* (GM, Ball, Zaku I, Rick Dom, Oggo, Torohachi), qu'on peut prendre en plusieurs exemplaires.
- **9 cartes Tactique** à choisir parmi celles autorisées pour l'équipe : une carte Signature exige son Unité (`tacticSignatures` dans `data.js`), une carte à trait exige au moins une Unité portant ce trait, les autres sont libres. Un paquet légal est proposé d'office.
- **Équipes sauvegardées** : à l'étape du paquet, « Enregistrer l'équipe » la garde dans le navigateur (5 au plus, clé `ga.teams.v1`) avec son nom. Elles apparaissent en haut de l'écran de composition, dans « Mes équipes » : Jouer, Modifier, Partager (code `GA1-…` à envoyer, qui s'importe au même endroit) ou Supprimer. Une équipe relue est revalidée : une Unité déjà dans l'équipe adverse la rend indisponible pour ce match, et une carte devenue interdite fait proposer un paquet légal à la place.
- **Instances** : une Unité prise en plusieurs exemplaires, ou présente dans les deux camps, reçoit un identifiant d'instance (`gm-fed`, `gm-fed-2`…) et garde l'identifiant de sa carte dans `originalId`. Les capacités doivent donc tester `unit.originalId || unit.id`. Les 6 Unités du Starter Set, identifiées par leur `id` dans le code d'origine, ne peuvent pas encore figurer dans les deux camps.

## Zoom et déplacement sur le plateau

Pincer à deux doigts (ou Ctrl + molette / pincement du trackpad) pour zoomer ; les boutons + / − / ⤢ en haut à droite du plateau font de même. Une fois zoomé, on se déplace en glissant (un doigt ou la souris en 2D ; deux doigts, ou Maj + glisser, en relief, où un doigt fait toujours tourner le plateau). Un double-clic sur le fond revient au plateau entier. En vue en relief, la caméra se rapproche de l'attaquant et de sa cible pendant chaque attaque, puis revient à la vue d'avant (sauf si le joueur a lui-même zoomé). En fin de partie, « Image à partager » crée un récapitulatif (vainqueur, score, Unités, MVP) à enregistrer ou partager. Sur téléphone, le plateau 2D tient dans la largeur de l'écran.

IA des Unités Zeon du Deluxe Set : ces Unités n'ont presque aucune source d'Énergie, si bien que l'IA tirait à chaque Activation et ne pouvait plus jouer Emergency Escape, Tri-Star Assault, Mine Cluster, Saturated Fire ni Push Through. Elle se recharge désormais quand son attaque est faible et que l'Énergie débloque une de ces capacités (`A.energyValue`), compte ces Réactions dans la valeur des jetons Énergie et garde la dernière Énergie de Zeong pour Emergency Escape. Sur 64 parties IA contre IA en 5 contre 5, l'équipe Zeon du coffret gagne 34 % des parties au lieu de 22 % ; Mine Cluster passe de 9 à 45 utilisations sur 32 parties. En 3 contre 3 (trios Zeon du coffret contre Gundam, Guncannon et Guntank, 60 parties par version), aucun effet mesurable : 26 victoires Zeon contre 28 avant.

Sur téléphone, les grands plateaux 5 contre 5 (19 × 18 cases) suivent l'Unité active : à chaque Activation, la vue se centre sur elle avec un zoom d'au moins ×1,9 (`phoneFollowCamera`), sinon une case ne ferait qu'environ 18 pixels.

**Bilan de la partie** (écran de fin, « Bilan de la partie ») : courbe du score case par case de la Chronologie, moment où le vainqueur prend la tête pour de bon, moments clés (destructions, Objectifs pris et décomptés, Garnisons détruites ou secourues, regroupées par Phase) et, pour chaque Unité, Dégâts infligés et subis, destructions et fois où elle a été détruite. Disponible aussi pour les deux joueurs en ligne.

## Vue en relief (isométrique)

Le bouton « 3D » de la barre du haut incline le plateau et extrude chaque case selon son niveau ; les terrains infranchissables deviennent des piliers. On le fait tourner à tout moment en le **faisant glisser** horizontalement (souris ou doigt) ; un double-clic sur le fond remet l'orientation d'origine. L'angle est mémorisé (`ga.isoAngle`). C'est un post-traitement du plateau 2D (`applyIsoView` dans `game.js`) : les clics, surbrillances et effets restent ceux du rendu normal. Le choix est mémorisé dans le navigateur (`ga.isoView`). Les Unités officielles y sont représentées par leur **figurine** (`assets/figures/<carte>.webp`, champ `figure` des Unités, détourée depuis la liste officielle) ; les Unités sans figurine (Secret, GQX, deux Zaku II de la démo) gardent le pion rond.

## Multijoueur en ligne

« 2 JOUEURS » propose de jouer sur le même écran, de **créer une partie en ligne** ou d'en **rejoindre** une avec un code de 4 lettres. Le joueur 1 (hôte) choisit les équipes et le terrain ; son navigateur fait tourner la partie et envoie l'état au joueur 2, dont les clics sont renvoyés à l'hôte. Chaque écran se bloque quand c'est à l'autre de décider (son tour ou une Réaction de son camp) ; en fin de partie, chacun utilise librement l'écran de résultat. `server.js` ne fait que relayer les messages d'un salon ; il ne connaît pas les règles. Les parties en ligne ne sont pas sauvegardées : si l'hôte recharge sa page, la partie est perdue (l'invité, lui, peut revenir avec le même code depuis le même onglet).

**Inviter par QR code** : à la création de la partie, l'hôte voit un QR code et un lien (« Copier le lien », « Partager… » sur mobile) ; le bouton « Inviter (QR code) » du badge « EN LIGNE » le rouvre tant que l'adversaire n'est pas là. Scanner le code ou ouvrir le lien (`?join=CODE`) affiche directement « Rejoindre » avec le code déjà rempli. Le QR code est fabriqué dans le navigateur (`qr.js`, sans dépendance ni service externe).

**Quitter une partie en ligne** : le bouton « ✕ Quitter » du badge « EN LIGNE » (visible même par-dessus les menus) ferme le salon et revient à l'écran titre, avec une confirmation si l'adversaire est connecté ou si la partie a commencé. Revenir au titre depuis le choix du jeu ferme aussi le salon.

**À vous de jouer** : quand la main passe à un joueur (son tour ou une Réaction de son camp), le badge « EN LIGNE » pulse et un carillon retentit, sauf son coupé. Le téléphone vibre (Android). Si la page est en arrière-plan, le titre de l'onglet l'annonce, et une notification système apparaît si le joueur l'a autorisée en entrant en ligne ; la toucher ramène au jeu. Sur iPhone, les notifications ne fonctionnent que pour le jeu ajouté à l'écran d'accueil.

Protections :

- **Places réservées** : à la création et à l'arrivée, le serveur remet à chaque joueur un jeton secret. Après une coupure (changement de réseau, page rechargée par l'invité), seul ce jeton permet de reprendre la place : quelqu'un qui devine le code ne peut pas s'installer à la place d'un joueur déconnecté. Un joueur qui revient avec son jeton remplace aussi une ancienne connexion pas encore détectée comme morte.
- **Serveur** : une requête malformée reçoit une erreur 400 au lieu de faire tomber le serveur. Un seul salon par connexion, au plus 1000 salons et 400 connexions. 20 codes faux d'affilée coupent la connexion. Un message ne dépasse pas 4 Mo, même découpé en plusieurs morceaux. Un ping toutes les 30 s libère les connexions mortes.
- **Invité** : rien de ce que l'hôte envoie n'est exécuté. Le HTML recopié des fenêtres perd scripts, gestionnaires d'événements et liens `javascript:`, et les textes de l'état perdent les caractères `<`, `>`, `"`, `'` et `` ` ``. L'invité ne reçoit ni la main de l'hôte ni l'ordre des pioches, seulement leur nombre de cartes.

## Application, accessibilité, aide

- **Application installable (PWA)** : « Ajouter à l'écran d'accueil » ouvre le jeu en plein écran. Le cache hors ligne (`sw.js`) n'est actif qu'en HTTPS ou sur `localhost` (exigence des navigateurs). Après la première ouverture, toutes les images et sons (~35 Mo) sont téléchargés en arrière-plan d'après `/asset-list.json` (chemin + empreinte, servi par `server.js`) ; aux mises à jour suivantes, seuls les fichiers modifiés sont retéléchargés. L'écran titre affiche « hors ligne ✓ » quand tout est prêt.
- **Mode daltonien** (bouton ◐, ou dans le pense-bête) : le second camp passe en orange, et chaque camp reçoit une forme (contour plein / en tirets, ● / ◆) ; les cases attaquables sont hachurées.
- **Son** : le bouton haut-parleur de l'écran titre coupe musique et effets, comme le menu audio en partie ; le choix est mémorisé (`ga.muted.v1`). Son coupé, le jeu ne démarre aucun son : la musique d'une autre application (iPhone) n'est pas interrompue.
- **Pense-bête** (écran titre, ou bouton ⬡ en partie) : tous les symboles du plateau avec leur effet, et les abréviations (HP, PV, TL, P, F, LDV), aussi expliquées dans la page « Lexique » du Guide.
- **Cartes** (écran titre) : galerie de toutes les cartes Unité et Tactique, par équipe, avec agrandissement ; le bouton du bas télécharge toutes les cartes dans un ZIP.
- **Partie d'entraînement** (depuis le Guide) : une partie préparée contre l'IA, avec un panneau qui guide chaque action. **Entraînement 5 contre 5** : sur Ghost Colony avec les deux camps du coffret Deluxe, il fait déployer une Unité depuis la White Base, manœuvrer le vaisseau, puis présente les règles des vaisseaux et des tours de commandement.

## Jouer hors ligne sur un réseau local (HTTPS avec un certificat maison)

Sur un serveur domestique sans nom de domaine public, Let's Encrypt ne peut pas délivrer de certificat. Caddy peut alors signer le sien avec son autorité interne ; il suffit de faire confiance une fois à cette autorité sur chaque appareil. Dans les exemples, remplacez `gaonline.exemple.home` par le nom du serveur, et `8130` par le port du jeu.

**Côté serveur (Caddyfile)** :

```caddyfile
{
    # Pas de redirection forcée vers HTTPS : les autres sites restent en http://.
    auto_https disable_redirects
    skip_install_trust
}

http://gaonline.exemple.home {
    # Certificat racine de l'autorité interne, à installer sur les appareils.
    handle /certificat-maison.crt {
        root * /data/caddy/pki/authorities/local
        rewrite * /root.crt
        header Content-Type application/x-x509-ca-cert
        file_server
    }
    handle {
        reverse_proxy localhost:8130
    }
}

https://gaonline.exemple.home {
    tls internal
    reverse_proxy localhost:8130
}
```

`auto_https off` empêcherait la création du certificat : utilisez `disable_redirects`. Le jeu en ligne (WebSocket) passe aussi par l'adresse https, sans réglage en plus.

**Sur iPhone / iPad** (une fois par appareil, dans **Safari** — un autre navigateur ne sait pas installer le profil) :

1. Ouvrir `http://gaonline.exemple.home/certificat-maison.crt` (en **http**), toucher **Autoriser** puis **Fermer**.
2. **Réglages** → **Profil téléchargé** (en haut, sous votre nom ; sinon **Général → VPN et gestion de l'appareil**) → **Installer**, code de l'appareil, **Installer** à nouveau, **OK**.
3. **Réglages → Général → Informations → Réglages des certificats** (tout en bas) : activer **Caddy Local Authority** et confirmer. Étape souvent oubliée : sans elle, Safari refuse le site.
4. Ouvrir `https://gaonline.exemple.home` (en **https**, aucun avertissement ne doit apparaître), puis **Partager → Sur l'écran d'accueil → Ajouter**. Supprimer une éventuelle ancienne icône créée en http : elle ne fonctionnera jamais hors ligne.
5. Lancer le jeu depuis la nouvelle icône, avec le réseau (en wifi de préférence) : l'écran titre affiche « hors ligne ✓ » une fois les ~35 Mo d'images et de sons téléchargés. Vérification : mode Avion, puis rouvrir le jeu.

**Sur Android** : ouvrir le même lien `.crt`, puis **Paramètres → Sécurité → Chiffrement et identifiants → Installer un certificat → Certificat CA** (le chemin varie selon les marques), et ajouter le site à l'écran d'accueil depuis Chrome en https. **Sur ordinateur** : importer `root.crt` dans le trousseau du système (macOS : Trousseaux d'accès, « Toujours approuver » ; Windows : « Autorités de certification racines de confiance »).

Le certificat racine de Caddy est valable dix ans ; les certificats du site sont renouvelés automatiquement, sans rien refaire sur les appareils. Si le volume de données de Caddy (`/data`) est supprimé, une nouvelle autorité est créée et il faut réinstaller le certificat partout.

## Sauvegarde et tests automatiques

- **Sauvegarde** : l'état de la partie est enregistré dans le navigateur (`localStorage`, clé `ga.save.v1`) au début de chaque Activation ; « Reprendre la partie » sur l'écran titre le recharge. La sauvegarde est effacée quand la partie se termine.
- **Audit de l'interface** : `tests/ui-audit.js` parcourt tous les menus sur 5 appareils émulés (iPhone, iPad, Android, ordinateur Chrome et Safari) et signale les icônes décentrées, les boutons voisins mal alignés et les éléments qui dépassent dans un coin biseauté. Les icônes de l'interface sont dessinées en SVG (index.html, `UI_ICONS` / `UI_ICON_INLINE` dans game.js) et non avec des caractères (🔊, ⬡, ⚠…), dont la position dépend des polices de chaque appareil ; les boutons sont alignés sur leur centre. La commande est en tête du fichier.
- **Rapport d'équilibrage** : avec `RESULTS=fichier.jsonl`, `tests/autoplay.js` enregistre le bilan de chaque partie (équipes, paquets, cartes jouées, destructions) ; `node tests/balance-report.js fichier.jsonl` en tire les taux de victoire par camp, scénario, Unité et carte, et signale ce qui ressemble à un bug (carte jamais jouée…).
- **Parties automatiques** : avec `?autoplay` dans l'adresse, l'IA joue les deux camps d'une partie 1 joueur. `tests/autoplay.js` s'en sert pour enchaîner des parties complètes en temps accéléré (équipes libres et scénarios tirés au hasard) et signaler plantages et blocages ; la commande est en tête du fichier.
- **Niveaux d'IA** : la Difficile est la Normale avec surtout un réglage, `tempo` : elle juge plus sévèrement le coût en Chronologie de chaque attaque. Deux écarts plus anciens restent dans `game.js` (`aiTakePrimary`) : hors scénario de ravitaillement, elle ne fait pas le Sprint de capture d'Objectif de la Normale, et à partir de la Manche 8 elle presse davantage les Objectifs quand elle doit attaquer. Avec ce code, elle gagne 56,7 % de 240 parties contre la Normale (IC 95 % : 50–63 %). Un banc d'essai permet de comparer d'autres réglages : `AI_FED=hard AI_ZEON=normal AI_TWEAK=a,b node tests/autoplay.js` (URL `?aiTweak=a,b`) fait jouer une Difficile = Normale + exactement ces réglages (`tempo`, `obj`, `rescue`, `lookahead`, les anciens groupes `primary`, `cards`, `target`, `position`, et `dumb`, une IA au hasard qui sert d'étalon : 1 victoire sur 80). `node tests/balance-report.js` résume alors la comparaison.

## Deluxe Set 01 et Paint Pack 01

Contenu officiel ajouté d'après les cartes et le livret de règles. Le Deluxe Set est un coffret 5 contre 5 sans trio tout fait (ses fiches de scénario 3 contre 3 demandent de composer son équipe). Le choix des équipes propose donc « Deluxe Set 01 · Fédération / Zeon » : on y choisit 3 des 5 Unités du camp, avec un bouton de trio conseillé. Toutes ces Unités restent aussi disponibles en équipe libre.

- **Unités** : Gundam « Committed to the End », Guncannon « Bastion of Fire », Guntank « Long-Range Support », GM, Ball, Zaku I, Rick Dom, Oggo, Zeong (avec sa forme Zeong Head) et Zaku Minelayer (avec ses 6 Space Mines). Paint Pack 01 (équipe « réservoir » `pa01-fed`) : Gundam « Elite Mobile Suit », Guncannon « In Position », Guntank « Battlefield Bombarder ». Elles appartiennent aux équipes « réservoir » `dx01-fed` / `dx01-zeon` (`builderOnly`, sans trio prédéfini) et portent leur trait officiel (`traits: ["trait-ef"]` ou `["trait-zeon"]`).
- **Cartes Tactique** (39) : les Signatures All In, Bulwark Siege, Dig In, Veteran Swing, Minefield Cascade, Cowardly Reflex, Protective Shot, Last Shooting et Three-Pronged Assault ; Interference, Sayla’s Encouragement, Federation Advance, Zaku Ambush Tactics, Three Man Team, Bold Stand, Colony Suppression, White Base Support, Guerrilla Tactics, Ball Reinforcements, Oggo Reinforcements ; plus : Patch System, Focus, Shoulder Bash, Contest Ground, Breaker Sweep, Clean Shot, Pin Down, Federation Fire, Underdog Strike, Systematic Elimination, Formation Defense, Federation Shield, Dominion of Zeong (Signature de Zeong), Zeonic Devotion, Through the Debris, Formative Strength, Defensive Matrix, Zeon Fortification, Counter Attack. `team: "dx01-common"` = sans condition ; `trait-ef` / `trait-zeon` = au moins une Unité portant ce trait.
- **Saturated Fire (Oggo)** : à utiliser avant l'attaque ; pendant l'Activation, 120mm Machine Gun vise aussi un ennemi supplémentaire à Portée 3 en ligne de vue, et un seul jet de dés s'applique aux deux cibles (Boucliers de chacune, Critique Désarmement sur les deux), sur le modèle des attaques qui touchent plusieurs cibles.
- **Attaques hors de son tour** : `dxOutOfTurnAttack` (game.js) fait attaquer une Unité hors de sa propre Activation, cible imposée, sur le modèle d'Iron-Blooded Tenacity. Elle sert à Protective Shot, Zaku Ambush Tactics, Last Shooting et Three-Pronged Assault.
- **Renforts** : `E.addReinforcement` ajoute une Unité (profil `reinforcementProfile` de la carte DX01-U05A / U11A) à la réserve en cours de partie ; détruite, elle est retirée du jeu.
- **Vaisseaux (p. 41-42)** : White Base (HP 30, PV 15, 2-Barrel Main Guns, Battlefield Assistance) et Musaï (HP 20, PV 12, Twin Mega Particle Gun avec Force +3 contre un vaisseau, Call to Arms). Une pièce de 3 cases (proue, milieu, poupe) ; la position de l'Unité est sa proue et `carrierCells` donne les trois cases (`E.carrierMoves`, `E.placeCarrier`, `E.carrierDeployHexes`, `E.attackOrigin`). Avancée et Sprint : le joueur choisit la case de la proue puis, si besoin, l'orientation ; la proue ou la poupe mène tout le déplacement, le vaisseau pivote pour rester aligné, ignore pièces et terrain en chemin, ne finit ni sur une Unité ni sur une Garnison, et ses 3 cases doivent finir au même niveau. Portée et ligne de vue depuis la proue, sa propre coque bloque sa vue ; on peut le viser sur n'importe laquelle de ses cases. Ni Engagement, ni Poussée/Attraction, ni déplacement par une capacité (`E.reachable` ne renvoie rien pour lui). Les Unités se déploient sur une case libre à côté du milieu (l'IA prend la meilleure ; le joueur peut changer de case tant qu'il n'a rien fait). Détruit, il est désactivé : il reste sur le plateau, bloque passage et ligne de vue, quitte la Chronologie et ne conteste plus d'Objectif ; on se déploie toujours depuis lui. Il ne ramasse pas les jetons (la règle n'en dit rien). Avant la partie, chaque joueur choisit son vaisseau (White Base ou Musaï, les deux camps peuvent prendre le même) ; par défaut White Base pour le camp bleu, Musaï pour le camp rouge ; l'IA garde le sien par défaut.
- **Operation Star One** (fiche relevée case par case ; les niveaux de la forteresse ne sont pas chiffrés sur la fiche : contour doré = niveau 1, sommet autour de l'Objectif 4 = niveau 2) :
  - Objectifs 1 à 3 = 5 PV, 4 (sommet) = 8 PV, 5 = point d'observation, 5 PV, et Sprint +1 pour toutes les Unités du camp qui le contrôle (`dashBonus`).
  - Poste de commandement de Kycilia : structure de Zeon à 10 HP, modélisée comme une Garnison spéciale (`kyciliaPost`) : attaquable, bloque passage et ligne de vue, n'engage pas, ne se secourt pas. Précision +1 aux Unités de Zeon à 3 cases ou moins ; 5 PV pour Zeon à chaque fin de Phase s'il tient ; détruit : 10 PV (Phase 1) ou 5 PV (Phase 2).
  - White Base : en fin de déplacement sur ou à côté d'un Objectif de la forteresse, la Fédération peut l'échouer (désactivée, aucun PV pour Zeon). Désactivée d'une façon ou d'une autre, elle libère 4 capsules d'évacuation sur les Objectifs 1 à 4 : une Unité de la Fédération dessus ou à côté les secourt (action principale, TL2, +5 PV) ; une Unité de Zeon posée dessus les bloque. Pendant chaque Activation du RX-78-2, « Guidage d'Amuro » déplace une capsule de 3 cases.
  - Duel de Newtypes : 5 PV si le RX-78-2 détruit Zeong, ou Zeong le RX-78-2 (dernier attaquant à l'avoir touché).
  - Cartes propres (ajoutées d'office ; chaque joueur choisit les 6 autres cartes parmi celles autorisées pour ses Unités, sur l'écran de préparation ; jamais proposées ailleurs) : Hyperspeed, Amuro’s Guidance, N Field Assault pour la Fédération ; Casval’s Vengeance, Kycilia’s Final Stand, N Field Defense pour Zeon.

Les capacités liées à une Unité ne doivent jamais tester la faction du camp (`state.factions`) : en équipe libre, une Unité peut être dans n'importe quelle équipe. Tester la présence de l'Unité ou de la carte.

## Règles : points vérifiés contre le livret officiel

Référence : le livret officiel v1.2 (6 novembre 2026 ; les numéros de page ci-dessous sont ceux de la v1.0, décalés d'une page à partir de « Moving »), les fiches de scénario, les pages « nouvelles règles » et correctifs de Bandai, et les cartes officielles (rangés dans `docs/`, hors dépôt). Les règles du dépôt d'origine ne font pas foi.

- **Changements de la v1.2 appliqués** : une Unité qui se déploie directement sur une Amélioration ou une Énergie la ramasse (déploiement depuis un vaisseau ; changer de case de sortie annule ce ramassage) ; Challenge ne se résout pas si le défenseur allié ne peut pas échanger sa place (jamais avec un vaisseau). FAQ officielle de Bandai (133 questions, novembre 2026) relue : nos règles y sont conformes ; seul Call to Arms (Musaï) a été corrigé, une Portée exigeant la ligne de vue (Q.62, Q.108). Le glossaire de la FAQ résume la ligne de vue plus sommairement que le livret (p. 20), dont on garde la règle détaillée. Le reste de la v1.2 précise sans changer : effets résolus autant que possible, capture d'un Objectif neutre, défausse des Tactiques, mot-clé « Primary » (aucune carte actuelle ne l'utilise).

- **Ligne de vue (p. 19-20)** : `sightGroups` (engine.js) calcule exactement les cases que traverse la ligne de centre à centre : une case coupée par un coin compte, un simple contact par un sommet non. Quand la ligne longe l'arête commune à deux cases, l'attaquant choisit laquelle compte, séparément à chaque arête. L'aperçu « LIGNE DE VUE » trace ce trait droit.
- **Attaques de zone et SP (p. 24)** : ligne de vue normale, mais les Unités et les Garnisons ne bloquent pas ; le relief et les Bases ennemies, oui. Aucune carte ne donne de règle propre au Twin Buster Rifle.
- **Terrain infranchissable (p. 38)** : il empêche seulement le déplacement. Il ne bloque pas la ligne de vue, et être poussé ou attiré dessus est une collision (p. 34-35, 2 Dégâts).
- **Déploiement (p. 12, p. 15)** : l'Unité est posée sur la case de sa Base, sur le plateau. Elle peut agir (attaquer, Sprint, Recharger, capacités, cartes) et doit seulement avoir quitté la Base avant la fin de son Activation. Un ennemi adjacent au même niveau l'engage. Sans aucune case où Avancer, elle Recharge et reste en Réserve.
- **Fenêtre « après le jet » (p. 25)** : l'attaquant joue d'abord ses capacités (Strikethrough, Claiming Vengeance), puis Disarm se déclenche, puis le défenseur répond (Quick Block).
- **Attaques de zone (p. 26)** : un bonus de Précision venant d'une capacité pour une seule cible (Corax adjacent) vaut pour toutes les cibles.
- **Azure Fang (fiche du scénario)** : une Unité qui finit son déplacement sur une caisse *peut* la ramasser (« Ramasser l'Objectif », action gratuite) ; l'IA la ramasse toujours.
- **Boucliers (p. 37)** : un Bouclier qui change d'Unité (Material Transfer, Swift Appropriation) est réactivé.
- **Cartes (vérification carte par carte, 115 cartes officielles)** : toutes les valeurs (HP, PV, TL, Portée, Force, coûts) correspondent. Corrigé : zone du Bop Missile (fleur en diagonale, l'Unité en touche deux cases), armes SP jamais utilisées en riposte à cible unique ni « à portée infinie », choix libre parmi les cartes de défense « après le jet » (p. 29), Beam Saber et Checkmate appliqués après le jet donc avant les Dégâts, Fracture du 240mm après les Dégâts, Colony Suppression aussi sur les collisions, Last Shooting sur la cible de son choix, Tri-Star Assault une fois par attaque, Inspiring Presence sur les attaques de zone, Attitude Control Vernier utilisé par l'IA. Second lot : Dismantle et Drone Assault jouables par toute Unité active ; cartes Londo Bell réservées aux équipes avec une Unité Londo Bell ; Hunter’s Edge et Shoulder Bash peuvent viser une Garnison ; Minefield Cascade et Mine Pack Thrusters laissent choisir les mines ; Dig In laisse choisir l’Objectif ; Garnisons déplacées avec le relief et à travers les alliés ; Emergency Escape facultative ; Sayla’s Encouragement sur tous les Dégâts ; traduction fidèle des 39 cartes Tactique DX01/PA01. Saturated Fire (Oggo) applique désormais un seul jet aux deux cibles, comme la carte.
- **Écarts connus restants** : les équipes Secret et GQX (non officielles) ont un paquet de 3 cartes ; une même Unité ne peut figurer dans les deux équipes que pour certaines boîtes ; les Debris Fields (p. 38) ne sont pas gérés (aucune carte n'en a) ; la fiche de Ghost Colony marque 5 cases autour de la White Base alors que la règle des vaisseaux n'en connaît que 3 : on garde les 3 cases alignées.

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

```bash
PORT=8080 node server.js
```

N'importe quel serveur statique (`python3 -m http.server 8080`…) suffit pour jouer seul ou à deux sur le même écran ; seul le jeu en ligne a besoin de `server.js`. Ouvrir directement `index.html` en `file://` fonctionne aussi, mais le ZIP des cartes de la galerie nécessite un vrai serveur HTTP (il utilise `fetch`).

## Traduction française

Le texte thaï et anglais d'origine a été remplacé directement dans le code (pas de système i18n). Pour rester cohérent lors d'ajouts ou de mises à jour :

| Anglais | Français | Anglais | Français |
|---|---|---|---|
| Unit | Unité | Attack Roll | Jet d'attaque |
| Upgrade | Amélioration | Critical / Hit / Miss | Critique / Touche / Raté |
| Mystery Upgrade | Amélioration mystère | Shield / Strength / Speed | Bouclier / Force / Vitesse |
| Timeline | Chronologie | Accuracy | Précision |
| Energy | Énergie | Slow / Fracture | Ralenti / Fracture |
| Range | Portée | Tactic | Tactique |
| LOS | ligne de vue (LdV) | Command | Commandement |
| Damage | Dégâts | Response | Réaction |
| Dash | Sprint | Ongoing | Permanent |
| Advance | Avancée | Garrison | Garnison |
| Round | Manche | Rescue | Secours |
| VP | PV (points de victoire) | Token | Jeton |
| Hex | case | Primary Action | Action principale |
| Deck | Pioche | AI | IA |

Conventions :

- **Restent en anglais** : les noms propres (unités, armes, cartes Tactique, capacités, équipes, scénarios), ainsi que `HP` (`PV` désigne déjà les points de victoire).
- **Clés de code à ne pas traduire** : certaines valeurs sont à la fois affichées et comparées dans le code. Par exemple `timing: "COMMAND" | "ATTACK" | "RESPONSE"`, les types d'Amélioration (`shield`, `speed`, `strength`) et les labels de déplacement (`"Advance"`, `"Dash"`, `"Critical Rescue"`, testés via `label===` ou `/dash/i`). Elles restent en anglais dans les données et passent par une petite table de correspondance à l'affichage.
- **Typographie** : espace insécable avant `:` et apostrophe typographique `’`. L'apostrophe ASCII `'` casse les chaînes JS délimitées par des apostrophes.
- **Texte des cartes** : `data.js` contient deux textes par carte. `text` est le résumé de règle ; `textEn` est la traduction fidèle du texte imprimé, aujourd'hui en français malgré le nom du champ. La fenêtre d'une carte affiche `textEn` en priorité.
- **Tests** : quelques tests vérifient des libellés affichés (`VOIR · CONFIRMER`, `AUCUNE CASE LÉGALE`, `LdV BLOQUÉE`…). Si tu changes un libellé, adapte `tests/regressions.test.js`.

## Tests

Les tests de non-régression tournent sous Node.js :

```bash
node tests/regressions.test.js
```

Sans Node installé localement :

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine node tests/regressions.test.js
```
