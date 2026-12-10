# Gundam Assemble — Online

[Version française](README.md) · English

A browser version of the *Gundam Assemble* board game (Beta15 RC build). It supports:

- **Players:** 1 player against the AI (Normal or Hard), or 2 players on the same screen or online.
- **Teams:** ready-made teams, a free squad, or a unit draft.
- **Maps:** the official scenarios or random maps.
- **Offline:** playable without a network once installed.

This branch (`fr`) is **translated into French**: the interface, the battle log, the game vocabulary and the card texts. Button names quoted below are the French labels you will see on screen. Official card images are in English; unofficial and demo cards are in Thai. Each card's translated text appears in a panel next to its image.

The game is plain HTML and vanilla JavaScript, with no dependencies and no build step. `server.js` is a dependency-free Node script that serves the files and relays online games. Any static file server is enough for solo or same-screen play.

## Layout

| File / folder | Purpose |
|---|---|
| `index.html` | Entry point (title screen, team selection, board) |
| `game.js` | UI, board rendering, turn flow |
| `engine.js` | Rules engine (setup, movement, combat, damage…) |
| `ai.js` | Computer opponent |
| `data.js` | Data: units, tactic cards, scenarios |
| `mapgen.js` | Random map generator |
| `qr.js` | QR code for the online invitation link (no dependency) |
| `server.js` | Dependency-free Node server: serves the game and relays online games (WebSocket `/ws`) |
| `sw.js`, `manifest.webmanifest` | Installable app (PWA) and offline cache |
| `card-download.js` | ZIP of every card, built in the browser (button at the bottom of the "CARTES" gallery) |
| `styles.css` | Styles |
| `assets/` | Images (cards, tokens, icons, scenarios) and sounds |
| `tests/` | Regression tests, automated games, balance report (Node.js) |
| `.github/workflows/ci.yml` | CI: syntax check, tests and a few AI-vs-AI games on every push |

## Scenarios

| Scenario | Source | Feature |
|---|---|---|
| Sleeping Leviathan | Starter Set 01 | Objective control (5/5/8/8 VP) |
| Azure Fang | Starter Set 01 | Flags to pick up, water |
| Operation Lockdown | Deluxe Set 01 | Objective control (8/5/5/5 VP), impassable terrain |
| Operation Gravedigger | Deluxe Set 01 | Objectives (5/8/8 VP), Minovsky Particles, Fusion Charges |
| Operation Star One | Deluxe Set 01 (episode) | 5 vs 5, assault on A Baoa Qu: Objectives 5/5/5/8 VP + Vantage Point (5 VP, Dash +1), Kycilia's Command Post, White Base crash-landing, Evacuation Launches, Newtype Duels, 3 scenario cards per side |
| Operation Ghost Colony | Deluxe Set 01 | 5 vs 5, 19 × 18 board, Carriers instead of Bases, silos (5/5/8/8 VP), Command Towers (Strength +1 per tower held) |

A scenario is an entry in `maps` in `data.js` (token coordinates, levels, water, `impassable`), plus a button in `index.html` and a preview in `assets/scenarios/`. The official scenario sheets used as reference go in `docs/`, which is ignored by git.

## Random maps

On the map screen, "Carte aléatoire" (random map) generates a 15 × 13 board (`mapgen.js`) from a number.

- **Seeds:** the same seed always gives the same map, so a map can be replayed or shared ("↻ Autre carte" for a new one, or type the number).
- **Symmetry:** only half the board is drawn. The other half is its 180° rotation around the centre, so both sides get exactly the same map.
- **Themes:** Heights, Lakes, Ruins (impassable pillars) and Minovsky Nebula.
- **Checks:** a map is kept only if each Base can reach the other Base and every Objective and Garrison, and if some terrain cuts across the centre.
- **Game mode, drawn from the seed:** area control (Sleeping Leviathan rules: 4 Objectives at 5, 5, 8 and 8 VP), supply (Azure Fang crates, 5 VP each when carried at Phase end), Fusion Charges (Gravedigger: central Objective 5 VP, edge Objectives 8 VP, two Fusion Charge caches) or Command Towers (Ghost Colony: usual Objectives plus two towers, Strength +1 per tower held). 7 Garrisons per side in every mode. Caches and towers come in symmetric pairs and must be reachable from each Base.
- **Scenery, drawn from the seed:** earth, space (Gravedigger palette) or city (Lockdown palette).
- **Saves and online games** regenerate the map from its number.
- **5 vs 5:** the tile's "3 contre 3 / 5 contre 5" button (official game only) switches to the large format: a 19 × 18 board like Ghost Colony (odd columns one hex shorter), one Carrier per side instead of Bases (column drawn from the seed, the Federation's mirrors Zeon's), 10 Garrisons per side, more terrain and longer distances. The 4 modes and 3 sceneries are drawn the same way; squads have 5 units and each player picks a Carrier. A 5 vs 5 map number (`random5-<n>`) is separate from a 3 vs 3 one, and existing 3 vs 3 maps are unchanged. Over 24 AI-vs-AI 5 vs 5 random games, all finished, the blue side won 13.

## Official, unofficial and demo content

Screen order: number of players, then the game, then the map, then the squads. The game:

- **Official game:** the Bandai boxes (Starter Set, EX-01, EX-02, Deluxe Set, Paint Pack), with the official English cards, as ready-made teams or a free squad. Only these units are offered in the free squad builder (`builderOrder` in `data.js`).
- **Unofficial:** the Secret (EVA-01, Mazinger Z, Mechazawa) and GQX teams. The original game's author created them with home-made Thai cards (`unofficial: true` in `teams`).
- **3 vs 3 or 5 vs 5:** the map decides. 5 vs 5 scenarios (Operation Star One, Operation Ghost Colony, official game only) need 5-unit squads (free squad, or one side of the Deluxe box: its 5 units are taken straight away, with a random legal deck) with one Carrier per side; no draft in this format.
- **Tournament · Challenger Cup** (official Organized Play Reference Guide v1.0.1, § 6.7.4): each player builds a pool of 4 units and 12 Tactics cards, then secretly picks 3 units and 9 cards legal for them, seeing the opponent's pool; both picks are revealed together. 3 vs 3 maps only. Against the AI (it picks on its own, without seeing yours), on one screen (pass the device) or online (the guest picks on their own device, messages `cc-select` / `cc-pick` / `cc-done`). Squads registered as `cc-fed` / `cc-zeon`.
- **Demo:** the two Federation / Zeon teams from the original demo set (`DM01` cards, in Thai, `demo: true`). Bandai later changed the names and effects of these cards, sometimes keeping the artwork, so they are not interchangeable with the final cards.

## In-game aids

- **Attack odds:** when choosing an attack's target, each legal target shows the expected damage after Shields and the chance to destroy it (`≈2,1 · 35%`). This is the AI's own calculation (`attackOutcomeStats`, ai.js), including Accuracy, criticals, Fracture and Shields.
- **Threat map** (the "⚠ MENACES" button next to "LIGNE DE VUE"): hatches in red the hexes enemy units can attack on their next activation (Advance, then attack, with Range and Line of Sight).
- **Rematch** (end screen, against the AI or on one screen): replays the same map with the same teams, or with the sides swapped. Replaying a daily challenge without swapping counts as a new attempt.

## Daily challenge and achievements

- **Daily challenge** (after "1 JOUEUR"): a random map and two free squads of 3 official units, with their decks, drawn from the date. They are therefore the same for everyone on a given day, against the Hard AI. On Sundays the challenge is 5 vs 5: a 5 vs 5 random map, one Deluxe Set 01 box side against the other (the player's side drawn from the date), each with its Carrier. The day's best result and number of attempts are kept in the browser (`ga.daily.v1`) and shown on the button, at the end of the game and in the statistics.
- **Achievements:** 20 goals, such as beating the Hard AI, winning without losing a unit, winning on the 4 official scenarios, with each official team or after a draft, or completing daily challenges. They unlock at the end of a game (`ga.achievements.v1`) and are listed in the statistics. Games recorded before achievements were added count too.

## Unit draft

The "DRAFT" option appears when choosing the second team, in every mode: 1 player, 2 players on one screen, or online.

1. The units of both chosen teams go into a shared pool.
2. Players pick in turn, in the order P1, P2, P2, P1, P1, P2, until each has 3 units. Tapping a unit shows its card with a "Prendre" (take) button.
3. Against the AI, the AI picks for its side, taking the strongest unit by VP, HP and Strength.

Online, the host chooses both teams and each player then picks on their own device. The host runs the draft: it sends the state to the guest after every pick and validates the guest's picks. If the guest has not joined yet, or is reconnecting, the draft waits and then sends the full state again.

Drafted teams are stored separately (`draft-fed` / `draft-zeon`), so the free squads they came from are left untouched. Each 9-card tactic deck takes the Signature cards of its units first, then the still-legal cards of its original team, and is completed like a free squad's deck.

## Free squad

Team selection offers "Composer son équipe" (build your squad), following the official rules (rulebook p. 39-40):

- **Any 3 units** from the official boxes, without duplicates. *Mass Produced* units (GM, Ball, Zaku I, Rick Dom, Oggo, Torohachi) are the exception and can be taken several times.
- **9 tactic cards** from those allowed for the squad. A Signature card requires its unit (`tacticSignatures` in `data.js`), and a trait card requires at least one unit with that trait; the other cards are unrestricted. A legal deck is suggested by default.
- **Saved squads:** at the deck step, "Enregistrer l'équipe" stores the squad in the browser, with its name (up to 5, key `ga.teams.v1`). Saved squads appear at the top of the squad builder under "Mes équipes", with four actions: play, edit, share (a `GA1-…` code that imports at the same place) or delete. A loaded squad is validated again: a unit already in the opposing squad makes it unavailable for that match, and a card that is no longer allowed gets a legal deck proposed instead.
- **Instances:** a unit taken several times, or present on both sides, gets an instance id (`gm-fed`, `gm-fed-2`…) and keeps its card id in `originalId`. Abilities must therefore test `unit.originalId || unit.id`. The 6 Starter Set units, which the original code identifies by `id`, cannot be on both sides yet.

## Board zoom and panning

- **Zoom:** pinch with two fingers (or Ctrl + mouse wheel, or a trackpad pinch). The + / − / ⤢ buttons at the top right of the board do the same.
- **Deluxe Set Zeon AI:** these units have almost no source of Energy, so the AI attacked every activation and could no longer use Emergency Escape, Tri-Star Assault, Mine Cluster, Saturated Fire or Push Through. It now Energizes when its attack is weak and Energy unlocks one of those abilities (`A.energyValue`), counts those Responses when valuing Energy tokens and keeps Zeong's last Energy for Emergency Escape. Over 64 AI-vs-AI 5 vs 5 games the Zeon box squad wins 34% instead of 22%; Mine Cluster went from 9 to 45 uses per 32 games. In 3 vs 3 (Deluxe Zeon trios against Gundam, Guncannon and Guntank, 60 games per version) there is no measurable effect: 26 Zeon wins versus 28 before.
- **Phones, 5 vs 5 maps:** the 19 × 18 boards follow the active unit: each activation centres the view on it at ×1.9 zoom or more (`phoneFollowCamera`); otherwise a hex would be about 18 pixels wide.
- **Pan:** once zoomed in, drag to move around: one finger or the mouse in 2D; two fingers or Shift + drag in the 3D view, where one finger always rotates the board.
- **Reset:** double-click the background to return to the whole board.
- **Combat camera:** in the 3D view, the camera moves closer to the attacker and its target during each attack, then returns to the previous view, unless the player zoomed in themselves.
- **Share image:** at the end of a game, "Image à partager" creates a summary image (winner, score, units, MVP) to save or share.
- **Game report:** "Bilan de la partie" on the end screen shows the score curve step by step along the Timeline, when the winner took the lead for good, key moments (destructions, Objectives captured and scored, Garrisons destroyed or rescued, grouped by Phase) and, per unit, damage dealt and taken, kills and times destroyed. Online, both players can open it.
- **Phones:** the 2D board fits the screen width.

## 3D (isometric) view

The "3D" button in the top bar tilts the board and extrudes each hex according to its level; impassable terrain becomes pillars.

- **Rotation:** drag horizontally with the mouse or a finger to rotate the board at any time. Double-click the background to restore the original orientation.
- **Saved settings:** the angle is saved in `ga.isoAngle` and the on/off choice in `ga.isoView`.
- **How it works:** this is a post-process of the 2D board (`applyIsoView` in `game.js`), so clicks, highlights and effects stay those of the normal rendering.
- **Figures:** official units are shown as their **figure** (`assets/figures/<card>.webp`, unit field `figure`, cut out from the official list). Units without a figure keep the round token: Secret, GQX, and two of the demo Zaku IIs.

## Online multiplayer

"2 JOUEURS" (2 players) offers three choices: play on the same screen, **create an online game**, or **join** one with a 4-letter code.

- **Invite by QR code:** when the game is created, the host sees a QR code and a link ("Copier le lien", plus "Partager…" on mobile); the "Inviter (QR code)" button on the EN LIGNE badge reopens it until the opponent arrives. Scanning the code or opening the link (`?join=CODE`) goes straight to "Rejoindre" with the code filled in. The QR code is generated in the browser (`qr.js`, no dependency or external service).
- **Leaving an online game:** the "✕ Quitter" button on the EN LIGNE badge (shown even above the menus) closes the room and returns to the title screen, asking for confirmation if the opponent is connected or the game has started. Going back to the title from the game choice also closes the room.
- **Who does what:** player 1 (the host) chooses the teams and the map. The host's browser runs the game and sends the state to player 2, whose clicks are sent back to the host.
- **Turns:** each screen locks when the other player must decide (their turn, or a Response from their side). At the end of the game, both players can use the result screen freely.
- **Server:** `server.js` only relays messages within a room and knows nothing of the rules.
- **No saves:** online games are not saved. If the host reloads the page the game is lost; the guest can come back with the same code from the same browser tab.

**Your turn:** when control passes to a player (their turn, or a Response from their side), the "EN LIGNE" badge pulses and a chime plays unless sound is muted. The phone vibrates on Android. If the page is in the background, the tab title says so, and a system notification appears if the player allowed it when going online; tapping it brings the game back. On iPhone, notifications only work when the game is added to the home screen.

Protections:

- **Reserved seats:** when a player creates or joins a room, the server gives them a secret token. After a disconnection (network change, guest page reload), only that token can reclaim the seat, so someone who guesses the code cannot take a disconnected player's place. A player who returns with their token also replaces an old connection that has not yet been detected as dead.
- **Server limits:**
  - a malformed request gets a 400 error instead of crashing the server;
  - one room per connection, at most 1000 rooms and 400 connections;
  - 20 wrong codes in a row close the connection;
  - a message cannot exceed 4 MB, even when split into fragments;
  - a ping every 30 s frees dead connections.
- **Guest:** nothing the host sends is executed. Mirrored dialog HTML loses scripts, event handlers and `javascript:` links, and state strings lose the characters `<`, `>`, `"`, `'` and `` ` ``. The guest never receives the host's hand or the draw order, only the number of cards in each.

## App, accessibility, help

- **Installable app (PWA):** "Add to Home Screen" opens the game full screen.
  - The offline cache (`sw.js`) only works over HTTPS or on `localhost`, as browsers require.
  - After the first visit, every image and sound (~35 MB) downloads in the background from `/asset-list.json` (path and content hash, served by `server.js`). After that, only changed files are downloaded again.
  - The title screen shows "hors ligne ✓" (offline ✓) once everything is ready.
- **Colour-blind mode** (◐ button, or from the cheat sheet): the second side turns orange, each side gets a shape (solid or dashed outline, ● or ◆), and attackable hexes are hatched.
- **Sound:** the speaker button on the title screen mutes music and effects, like the in-game audio menu. The choice is saved in `ga.muted.v1`. While muted the game starts no audio at all, so music from another app keeps playing on iPhone.
- **Cheat sheet** (title screen, or the ⬡ button in game): every board symbol with its effect, plus the abbreviations (HP, PV = VP, TL, P, F, LDV = LOS). The "Lexique" page of the Guide also explains them.
- **Cards** ("CARTES" on the title screen): a gallery of every unit and tactic card, by team, with a zoomed view. The button at the bottom downloads all cards as a ZIP.
- **Training game** (from the Guide): a prepared game against the AI, with a panel that guides each action. **5 vs 5 training**: on Ghost Colony with both Deluxe box sides, it has you deploy a unit from the White Base and manoeuvre the Carrier, then explains Carrier and Command Tower rules.

## Offline play on a home network (HTTPS with a home-made certificate)

On a home server without a public domain name, Let's Encrypt cannot issue a certificate. Instead, Caddy can sign its own with its internal authority; each device then needs to trust that authority once. In the examples, replace `gaonline.example.home` with the server's name and `8130` with the game's port.

**Server side (Caddyfile):**

```caddyfile
{
    # No forced redirect to HTTPS: other sites stay on http://.
    auto_https disable_redirects
    skip_install_trust
}

http://gaonline.example.home {
    # Root certificate of the internal authority, to install on devices.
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

https://gaonline.example.home {
    tls internal
    reverse_proxy localhost:8130
}
```

`auto_https off` would prevent the certificate from being created, so use `disable_redirects`. Online play (WebSocket) also goes through the https address, with no extra setting.

**On iPhone / iPad** (once per device, in **Safari**: other browsers cannot install the profile):

1. Open `http://gaonline.example.home/certificat-maison.crt` (over **http**), tap **Allow**, then **Close**.
2. **Settings** → **Profile Downloaded** (at the top, under your name; otherwise **General → VPN & Device Management**) → **Install**, enter the device passcode, **Install** again, **Done**.
3. **Settings → General → About → Certificate Trust Settings** (at the very bottom): enable **Caddy Local Authority** and confirm. This step is often forgotten, and without it Safari refuses the site.
4. Open `https://gaonline.example.home` (over **https**; no warning should appear), then **Share → Add to Home Screen → Add**. Delete any older icon created over http, because it will never work offline.
5. Launch the game from the new icon while online (preferably on Wi-Fi). The title screen shows "hors ligne ✓" once the ~35 MB of images and sounds have downloaded. To check, turn on Airplane mode and reopen the game.

**On Android:** open the same `.crt` link, then go to **Settings → Security → Encryption & credentials → Install a certificate → CA certificate** (the path varies by brand). Then add the site to the home screen from Chrome over https.

**On a computer:** import `root.crt` into the system keychain. On macOS, use Keychain Access and set it to "Always Trust"; on Windows, add it to "Trusted Root Certification Authorities".

Caddy's root certificate is valid for ten years, and the site certificates renew automatically with nothing to redo on the devices. If Caddy's data volume (`/data`) is deleted, a new authority is created and the certificate must be installed again everywhere.

## Saves and automated tests

- **Saves:** the game state is stored in the browser (`localStorage`, key `ga.save.v1`) at the start of each Activation. "Reprendre la partie" (resume) on the title screen reloads it, and the save is cleared when the game ends.
- **UI audit:** `tests/ui-audit.js` walks through every menu on 5 emulated devices (iPhone, iPad, Android, desktop Chrome and Safari) and reports off-centre icons, misaligned neighbouring buttons and elements reaching into a chamfered corner. UI icons are inline SVG (index.html, `UI_ICONS` / `UI_ICON_INLINE` in game.js), not font characters (🔊, ⬡, ⚠…) whose position depends on each device's fonts; buttons align on their centre. The command is at the top of the file.
- **Balance report:** with `RESULTS=file.jsonl`, `tests/autoplay.js` records a summary of each game (teams, decks, cards played, kills). `node tests/balance-report.js file.jsonl` then computes win rates by side, scenario, unit and card, and flags anything that looks like a bug (a card never played…).
- **Automated games:** with `?autoplay` in the URL, the AI plays both sides of a 1-player game. `tests/autoplay.js` uses this to run complete games in accelerated time, with random free squads and scenarios, and reports crashes and stalls. The command is at the top of the file.
- **AI levels:** Hard is Normal plus mainly one setting, `tempo`: it penalises the Timeline cost of each attack more heavily.
  - Two older differences remain in `game.js` (`aiTakePrimary`). Outside supply scenarios, Hard skips the Normal AI's objective-capture Dash. From round 8 on, it presses for Objectives harder when it needs to attack.
  - With this code, Hard wins 56.7 % of 240 games against Normal (95 % CI: 50–63 %).
  - A test bench compares other settings: `AI_FED=hard AI_ZEON=normal AI_TWEAK=a,b node tests/autoplay.js` (URL `?aiTweak=a,b`) plays a Hard AI made of Normal plus exactly those settings. `node tests/balance-report.js` then summarises the comparison.
  - Available settings: `tempo`, `obj`, `rescue`, `lookahead`, the old groups `primary`, `cards`, `target` and `position`, and `dumb`, a random AI used as a baseline that wins 1 game in 80.

## Deluxe Set 01 and Paint Pack 01

Official content added from the cards and the rulebook. The Deluxe Set is a 5-vs-5 box with no ready-made trio: its 3-vs-3 scenario sheets ask each player to build a squad. Team selection therefore offers "Deluxe Set 01 · Fédération / Zeon", where you pick 3 of that side's 5 units, with a suggested-trio button. All these units are also available in the free squad.

- **Units:**
  - Deluxe Set 01: Gundam "Committed to the End", Guncannon "Bastion of Fire", Guntank "Long-Range Support", GM, Ball, Zaku I, Rick Dom, Oggo, Zeong (with its Zeong Head form) and Zaku Minelayer (with its 6 Space Mines).
  - Paint Pack 01 (pool team `pa01-fed`): Gundam "Elite Mobile Suit", Guncannon "In Position" and Guntank "Battlefield Bombarder".
  - The Deluxe Set units belong to the pool teams `dx01-fed` / `dx01-zeon` (`builderOnly`, no preset trio). Every unit carries its official trait (`traits: ["trait-ef"]` or `["trait-zeon"]`).
- **Tactic cards (39):**
  - Signatures: All In, Bulwark Siege, Dig In, Veteran Swing, Minefield Cascade, Cowardly Reflex, Protective Shot, Last Shooting, Three-Pronged Assault and Dominion of Zeong (Zeong's Signature).
  - Also: Interference, Sayla’s Encouragement, Federation Advance, Zaku Ambush Tactics, Three Man Team, Bold Stand, Colony Suppression, White Base Support, Guerrilla Tactics, Ball Reinforcements, Oggo Reinforcements, Patch System, Focus, Shoulder Bash, Contest Ground, Breaker Sweep, Clean Shot, Pin Down, Federation Fire, Underdog Strike, Systematic Elimination, Formation Defense, Federation Shield, Zeonic Devotion, Through the Debris, Formative Strength, Defensive Matrix, Zeon Fortification and Counter Attack.
  - `team: "dx01-common"` means no requirement; `trait-ef` / `trait-zeon` means at least one unit with that trait.
- **Saturated Fire (Oggo):** used before the attack; for the activation, the 120mm Machine Gun also targets an additional enemy within Range 3 in Line of Sight, and a single roll applies to both targets (each one's Shields, Disarm critical on both), like other multi-target attacks.
- **Out-of-turn attacks:** `dxOutOfTurnAttack` (game.js) makes a unit attack outside its own Activation against a set target, on the model of Iron-Blooded Tenacity. Protective Shot, Zaku Ambush Tactics, Last Shooting and Three-Pronged Assault use it.
- **Reinforcements:** `E.addReinforcement` adds a unit to the reserve during the game, using the card's `reinforcementProfile` (DX01-U05A / U11A). Once destroyed, it is removed from the game.
- **Carriers (p. 41-42):** White Base (HP 30, VP 15, 2-Barrel Main Guns, Battlefield Assistance) and Musai (HP 20, VP 12, Twin Mega Particle Gun with Strength +3 against Carriers, Call to Arms). A 3-hex piece (bow, middle, stern); the unit's position is its bow and `carrierCells` holds the three hexes (`E.carrierMoves`, `E.placeCarrier`, `E.carrierDeployHexes`, `E.attackOrigin`).
  - **Movement:** pick the bow hex, then the facing if several are possible. The bow or the stern leads the whole move, and the ship pivots to stay in line. It ignores pieces and terrain on the way, cannot end on a unit or a Garrison, and all 3 hexes must end at the same level.
  - **Combat:** range and Line of Sight from the bow; its own hull blocks its view. It can be targeted on any of its hexes.
  - **Restrictions:** no Engagement, no Push/Pull, never moved by abilities (`E.reachable` returns nothing for it).
  - **Deployment:** units deploy on a free hex next to the middle hex. The AI picks the best one; a player may switch hexes until they act.
  - **Defeat:** a defeated Carrier is disabled. It stays on the board, still blocks movement and LOS, leaves the Timeline, no longer contests Objectives, and units can still deploy from it.
  - It does not pick up tokens (the rules are silent). Before the game each player chooses their Carrier (White Base or Musai; both sides may take the same one); by default White Base for blue, Musai for red; the AI keeps its default.
- **Operation Star One** (sheet transcribed hex by hex; the sheet does not number the fortress levels: gold outline = level 1, the top around Objective 4 = level 2):
  - Objectives 1-3 = 5 VP, 4 (top) = 8 VP, 5 = Vantage Point, 5 VP and Dash +1 for every unit of the side that controls it (`dashBonus`).
  - Kycilia's Command Post: a 10 HP Zeon structure, modelled as a special Garrison (`kyciliaPost`): it can be attacked, blocks movement and LOS, does not engage and cannot be rescued. Zeon units within 3 hexes get Accuracy +1; Zeon scores 5 VP at each Phase end while it stands; destroyed, it gives 10 VP (Phase 1) or 5 VP (Phase 2).
  - White Base: after a move ending on or next to a fortress Objective, the Federation may crash-land it (disabled, no VP for Zeon). Disabled either way, it releases 4 Evacuation Launches on Objectives 1-4. A Federation unit on or next to one rescues it (primary action, TL2, +5 VP); a Zeon unit standing on it blocks it. During each RX-78-2 activation, "Guidage d'Amuro" moves one launch up to 3 hexes.
  - Newtype Duels: 5 VP when the RX-78-2 defeats Zeong, or Zeong defeats the RX-78-2 (last attacker to have damaged it).
  - Scenario cards (always included; each player picks the other 6 cards among those allowed for their units on the setup screen; never offered elsewhere): Hyperspeed, Amuro’s Guidance, N Field Assault for the Federation; Casval’s Vengeance, Kycilia’s Final Stand, N Field Defense for Zeon.

Unit abilities must never test the side's faction (`state.factions`): in a free squad, a unit can be in any team. Test for the presence of the unit or the card instead.

## Rules checked against the official rulebook

Reference: the official Core Rulebook v1.2 (November 6, 2026; page numbers below are v1.0's, shifted by one page from "Moving" onward), the scenario sheets, Bandai's "new rules" and misprint-correction pages, and the official cards, kept in `docs/` and not tracked by git.

- **v1.2 changes applied:** a unit deploying directly onto an Upgrade or Energy picks it up (deployment from a Carrier; switching exit hex undoes that pickup); Challenge does not resolve if the defending ally cannot swap places (never with a Carrier). Bandai's official FAQ (133 questions, November 2026) checked: our rules match; only Call to Arms (Musai) was fixed, since a Range requires Line of Sight (Q.62, Q.108). The FAQ glossary summarises Line of Sight more loosely than the rulebook (p. 20), whose detailed rule we keep. The rest of v1.2 clarifies without changing play: resolve effects as far as possible, capturing a neutral Objective, Tactics discard pile, the "Primary" keyword (no current card uses it).

The original repository's rules are not authoritative.

- **Line of Sight (p. 19-20):** `sightGroups` in engine.js computes exactly which hexes the centre-to-centre line crosses. A hex clipped at a corner counts; a single vertex contact does not. When the line runs along the edge shared by two hexes, the attacker chooses which one counts, separately at each such edge. The "LIGNE DE VUE" preview draws this straight line.
- **AoE and SP attacks (p. 24):** normal Line of Sight, except that Units and Garrisons never block. Terrain and enemy Bases still do. No card gives the Twin Buster Rifle a Line of Sight rule of its own.
- **Impassable terrain (p. 38):** it only prevents movement and does not block Line of Sight. Being Pushed or Pulled into it is a collision (p. 34-35, 2 damage).
- **Deployment (p. 12 and 15):** the unit is placed on its Base hex, on the board. It may act (attack, Dash, Energize, abilities, cards) and only has to leave the Base before its activation ends. An adjacent enemy at the same elevation Engages it. If it has nowhere to Advance, it Energizes and stays in Reserve.
- **After-roll window (p. 25):** the attacker plays their abilities first (Strikethrough, Claiming Vengeance), then Disarm triggers, then the defender responds (Quick Block).
- **AoE attacks (p. 26):** an ability Accuracy bonus that applies to a single target (an adjacent Corax) applies to every target.
- **Azure Fang (scenario sheet):** a unit that ends its move on a crate *may* pick it up ("Ramasser l'Objectif", a free action). The AI always picks it up.
- **Shields (p. 37):** a Shield that changes unit (Material Transfer, Swift Appropriation) is reactivated.
- **Cards (checked card by card, 115 official cards):** every value (HP, VP, TL, Range, Strength, costs) matches. Fixed:
  - the Bop Missile area: the flower sits diagonally, and the unit touches two of its hexes;
  - SP weapons are never used for single-target counter-attacks, nor at unlimited range;
  - the defender chooses freely among the playable after-roll defence cards (p. 29);
  - Beam Saber and Checkmate apply after the roll, so before damage;
  - the 240mm Fracture applies after the damage;
  - Colony Suppression also triggers on collisions;
  - Last Shooting fires at a target of your choice;
  - Tri-Star Assault is limited to once per attack;
  - Inspiring Presence also works on area attacks;
  - the AI uses Attitude Control Vernier.

  Second batch:
  - Dismantle and Drone Assault can be played by any active unit;
  - Londo Bell cards need a squad with a Londo Bell unit;
  - Hunter's Edge and Shoulder Bash can target a Garrison;
  - Minefield Cascade and Mine Pack Thrusters let you choose the mines;
  - Dig In lets you choose the Objective;
  - moved Garrisons pay terrain costs and may pass through allies;
  - Emergency Escape is optional;
  - Sayla's Encouragement triggers on any damage;
  - the 39 DX01/PA01 Tactic cards have a faithful French translation.

  Saturated Fire (Oggo) now applies a single roll to both targets, as printed.
- **Known remaining deviations:**
  - The Secret and GQX teams (unofficial) have a 3-card deck.
  - The same unit can be in both squads only for some boxes.
  - Debris Fields (p. 38) are not implemented; no map has any.
  - The Ghost Colony sheet marks 5 hexes around White Base, while the Carrier rules only know 3; the 3 aligned hexes are used.

## Run locally with Docker

```bash
docker compose up -d --build
```

Then open <http://localhost:8080>.

To change the port:

```bash
GAONLINE_PORT=9000 docker compose up -d --build
```

To stop:

```bash
docker compose down
```

After changing the code, run `docker compose up -d --build` again: the files are copied into the image, not mounted.

## Run without Docker

```bash
PORT=8080 node server.js
```

Any static server (`python3 -m http.server 8080`…) is enough for solo or same-screen play; only online play needs `server.js`. Opening `index.html` directly over `file://` also works, but the card ZIP in the gallery needs a real HTTP server because it uses `fetch`.

## French translation

The original Thai and English text was replaced directly in the code; there is no i18n system. When adding or updating content, stay consistent with the glossary and conventions in the [French README](README.md#traduction-française). The main rules:

- **Kept in English:**
  - proper names (units, weapons, tactic cards, abilities, teams, scenarios);
  - `HP`, because `PV` already means victory points.
- **Code keys must not be translated.** Some values are both displayed and compared in the code:
  - `timing: "COMMAND" | "ATTACK" | "RESPONSE"`;
  - upgrade types (`shield`, `speed`, `strength`);
  - movement labels (`"Advance"`, `"Dash"`, `"Critical Rescue"`, tested with `label===` or `/dash/i`).

  They stay in English in the data and go through a small lookup table for display.
- **Typography:** use a non-breaking space before `:` and the typographic apostrophe `’`. The ASCII apostrophe `'` breaks JS strings delimited by apostrophes.
- **Card text:** `data.js` holds two texts per card. `text` is the rules summary. `textEn` is the faithful translation of the printed text, which is now in French despite the field name. A card's window shows `textEn` first.
- **Tests:** a few tests check displayed labels (`VOIR · CONFIRMER`, `AUCUNE CASE LÉGALE`, `LdV BLOQUÉE`…). If you change a label, update `tests/regressions.test.js`.

## Tests

The regression tests run under Node.js:

```bash
node tests/regressions.test.js
```

Without Node installed locally:

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine node tests/regressions.test.js
```
