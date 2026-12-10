/* Cartes aléatoires : plateau de 15 × 13 cases (format de Sleeping Leviathan, 3 contre 3) ou de 19 × 18 cases
   (format de Ghost Colony, 5 contre 5, vaisseaux à la place des Bases), généré à partir d'une graine.
   Équité : on ne dessine qu'une moitié du plateau, l'autre est son image par rotation de 180° autour de la
   case centrale ((7,6) ou (9,8)). Les deux camps ont donc exactement la même carte, Bases aux deux extrémités.
   Une carte n'est retenue que si chaque Base peut rejoindre l'autre Base et chaque Objectif / Garnison. */
(function (root) {
  "use strict";
  // Formats : 3 contre 3 (Bases) et 5 contre 5 (vaisseaux, Garnisons et reliefs plus nombreux, distances agrandies).
  // Grand plateau : colonnes impaires d'une case plus courtes (pas de case en r = 17), comme Ghost Colony.
  const LAYOUTS = {
    3: { cols: 15, rows: 13, center: { q: 7, r: 6 }, invalid: [], scale: 1, area: 1, garrisons: 7, upgradePairs: 4 },
    5: { cols: 19, rows: 18, center: { q: 9, r: 8 }, invalid: [1, 3, 5, 7, 9, 11, 13, 15, 17].map(q => [q, 17]), scale: 1.3, area: 1.7, garrisons: 10, upgradePairs: 4 },
  };
  let L = LAYOUTS[3], COLS = L.cols, ROWS = L.rows, CENTER = L.center, INVALID = new Set();
  let BASES = [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }];
  function useLayout(format) {
    L = LAYOUTS[format] || LAYOUTS[3]; COLS = L.cols; ROWS = L.rows; CENTER = L.center;
    INVALID = new Set(L.invalid.map(([q, r]) => `${q},${r}`)); C = toCube(CENTER.q, CENTER.r);
    BASES = format === 5 ? [] : [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }];
    ALL = []; for (let q = 0; q < COLS; q++) for (let r = 0; r < ROWS; r++) if (inBounds(q, r)) ALL.push({ q, r });
  }
  // Mode de jeu (règle officielle reprise d'un scénario) et décor, tirés au sort à partir de la graine de la carte.
  const MODES = {
    zone: { name: "Contrôle de zone", from: "Sleeping Leviathan" },
    supply: { name: "Ravitaillement", from: "Azure Fang" },
    fusion: { name: "Fusion Charges", from: "Operation Gravedigger" },
    towers: { name: "Tours de commandement", from: "Operation Ghost Colony" },
  };
  // Décors : palette d'un scénario officiel (classe CSS map-<scénario>), « terre » = palette par défaut.
  const DECORS = {
    terre: { name: "Terre", css: null },
    espace: { name: "Espace", css: "operation-gravedigger" },
    ville: { name: "Ville", css: "operation-lockdown" },
  };
  const THEMES = {
    hauteurs: { name: "Hauteurs", hills: [5, 7], cores: [1, 3], water: [0, 0], pillars: [0, 1], minovsky: [0, 0] },
    lacs: { name: "Lacs", hills: [3, 5], cores: [0, 1], water: [2, 3], pillars: [0, 0], minovsky: [0, 0] },
    ruines: { name: "Ruines", hills: [3, 5], cores: [0, 1], water: [0, 1], pillars: [2, 4], minovsky: [0, 0] },
    nebuleuse: { name: "Nébuleuse Minovsky", hills: [3, 5], cores: [0, 1], water: [0, 0], pillars: [1, 2], minovsky: [1, 2] },
  };

  // Générateur pseudo-aléatoire reproductible (mulberry32).
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const between = (rand, [lo, hi]) => lo + Math.floor(rand() * (hi - lo + 1));
  const key = (q, r) => `${q},${r}`;
  const inBounds = (q, r) => q >= 0 && q < COLS && r >= 0 && r < ROWS && !INVALID.has(`${q},${r}`);
  // Coordonnées « odd-q » (colonnes impaires décalées vers le bas) ↔ cubiques.
  const toCube = (q, r) => { const x = q, z = r - (q - (q & 1)) / 2; return { x, z, y: -x - z }; };
  const fromCube = ({ x, z }) => ({ q: x, r: z + (x - (x & 1)) / 2 });
  let C = toCube(CENTER.q, CENTER.r);
  function mirror(q, r) { const c = toCube(q, r); return fromCube({ x: 2 * C.x - c.x, z: 2 * C.z - c.z }); }
  function distance(a, b) { const p = toCube(a.q, a.r), s = toCube(b.q, b.r); return Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y), Math.abs(p.z - s.z)); }
  function neighbors(q, r) {
    const odd = q & 1;
    const dirs = odd ? [[0, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] : [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 0], [-1, -1]];
    return dirs.map(([dq, dr]) => ({ q: q + dq, r: r + dr })).filter(h => inBounds(h.q, h.r));
  }
  let ALL = []; useLayout(3);
  // Moitié « canonique » : une case de chaque paire symétrique (la case centrale est sa propre image).
  const canonical = h => { const m = mirror(h.q, h.r); return h.q < m.q || (h.q === m.q && h.r <= m.r); };

  function attempt(seed, modeId = "zone", format = 3) {
    useLayout(format);
    const rand = rng(seed);
    const sc = n => Math.round(n * L.scale), count = range => Math.round(between(rand, range) * L.area);
    // 5 contre 5 : vaisseaux (avant, milieu, arrière) dans une colonne paire, Zeon en haut, Fédération en bas (image).
    let carriers = [];
    if (format === 5) {
      const cq = [6, 8, 10, 12][Math.floor(rng(seed ^ 0x5bd1e995)() * 4)];
      const zeon = [{ q: cq, r: 2 }, { q: cq, r: 1 }, { q: cq, r: 0 }];
      carriers = [{ team: "zeon", cells: zeon }, { team: "fed", cells: zeon.map(h => mirror(h.q, h.r)) }];
    }
    const anchors = BASES.length ? BASES : carriers.flatMap(c => c.cells);
    const themeKeys = Object.keys(THEMES), themeId = themeKeys[Math.floor(rand() * themeKeys.length)], theme = THEMES[themeId];
    const terrain = new Map(); // key -> "e1" | "e2" | "water" | "pillar" | "minovsky"
    const reserved = new Set();
    for (const b of anchors) { reserved.add(key(b.q, b.r)); for (const n of neighbors(b.q, b.r)) reserved.add(key(n.q, n.r)); }
    const pick = list => list[Math.floor(rand() * list.length)];
    const setPair = (h, kind) => { const m = mirror(h.q, h.r); for (const c of [h, m]) if (!reserved.has(key(c.q, c.r))) terrain.set(key(c.q, c.r), kind); };
    const grow = (start, size, kind, allow = () => true) => {
      const blob = [start], seen = new Set([key(start.q, start.r)]);
      while (blob.length < size) {
        const from = pick(blob), next = pick(neighbors(from.q, from.r));
        if (!next || seen.has(key(next.q, next.r)) || reserved.has(key(next.q, next.r)) || !allow(next)) { if (rand() < 0.15) break; continue; }
        seen.add(key(next.q, next.r)); blob.push(next);
      }
      for (const h of blob) setPair(h, kind);
      return blob;
    };
    const half = ALL.filter(canonical).filter(h => !reserved.has(key(h.q, h.r)));
    // Collines (niveau 1), avec parfois un sommet de niveau 2 au milieu.
    const hills = [];
    for (let i = 0; i < count(theme.hills); i++) hills.push(grow(pick(half), 4 + Math.floor(rand() * 5), "e1"));
    for (let i = 0; i < count(theme.cores) && hills.length; i++) {
      const hill = pick(hills).filter(h => terrain.get(key(h.q, h.r)) === "e1");
      if (hill.length >= 4) grow(pick(hill), 1 + Math.floor(rand() * 2), "e2", h => terrain.get(key(h.q, h.r)) === "e1");
    }
    const flat = h => !terrain.has(key(h.q, h.r));
    for (let i = 0; i < count(theme.water); i++) { const s = pick(half.filter(flat)); if (s) grow(s, 3 + Math.floor(rand() * 4), "water", flat); }
    for (let i = 0; i < count(theme.minovsky); i++) { const s = pick(half.filter(flat)); if (s) grow(s, 4 + Math.floor(rand() * 4), "minovsky", flat); }
    for (let i = 0; i < count(theme.pillars); i++) { const s = pick(half.filter(flat).filter(h => distance(h, CENTER) <= sc(5))); if (s) setPair(s, "pillar"); }

    // Éléments de jeu, toujours par paires symétriques, jamais sur un pilier ni l'un sur l'autre.
    const used = new Set(reserved);
    const free = h => !used.has(key(h.q, h.r)) && terrain.get(key(h.q, h.r)) !== "pillar";
    const takePair = (filter = () => true) => {
      const options = ALL.filter(canonical).filter(h => { const m = mirror(h.q, h.r); return key(h.q, h.r) !== key(m.q, m.r) && free(h) && free(m) && filter(h); });
      const h = pick(options); if (!h) return null;
      const m = mirror(h.q, h.r); used.add(key(h.q, h.r)); used.add(key(m.q, m.r)); return [h, m];
    };
    const baseDistance = h => Math.min(...anchors.map(b => distance(h, b)));
    let objectives, objectiveValues, interactionPoints = [], commandTowers = [];
    const centerFree = free(CENTER) && !["water"].includes(terrain.get(key(CENTER.q, CENTER.r)));
    if (modeId === "fusion") {
      // Gravedigger : un Objectif au centre (5 PV), deux sur les bords (8 PV) ; deux caches de Fusion Charges.
      if (!centerFree) return null;
      used.add(key(CENTER.q, CENTER.r));
      const outer = takePair(h => distance(h, CENTER) >= sc(4) && baseDistance(h) >= sc(4) && Math.abs(h.q - CENTER.q) >= sc(4));
      const caches = takePair(h => distance(h, CENTER) >= sc(3) && distance(h, CENTER) <= sc(5) && baseDistance(h) >= sc(3) && terrain.get(key(h.q, h.r)) !== "water");
      if (!outer || !caches) return null;
      objectives = [CENTER, outer[0], outer[1]]; objectiveValues = [5, 8, 8]; interactionPoints = caches;
    } else if (modeId === "supply") {
      // Azure Fang : 4 caisses à ramasser et à garder jusqu'à la fin de la Phase, 5 PV chacune.
      const a = takePair(h => distance(h, CENTER) >= sc(1) && distance(h, CENTER) <= sc(3) && terrain.get(key(h.q, h.r)) !== "water");
      const b = takePair(h => distance(h, CENTER) >= sc(3) && distance(h, CENTER) <= sc(5) && baseDistance(h) >= sc(4) && terrain.get(key(h.q, h.r)) !== "water");
      if (!a || !b) return null;
      objectives = [a[0], a[1], b[0], b[1]]; objectiveValues = [5, 5, 5, 5];
    } else {
      // Objectifs : une paire centrale (5 PV) et une paire sur les flancs (8 PV), comme Sleeping Leviathan.
      const inner = takePair(h => distance(h, CENTER) >= sc(1) && distance(h, CENTER) <= sc(3));
      const outer = takePair(h => distance(h, CENTER) >= sc(4) && baseDistance(h) >= sc(4) && Math.abs(h.q - CENTER.q) >= sc(4));
      if (!inner || !outer) return null;
      objectives = [inner[0], inner[1], outer[0], outer[1]]; objectiveValues = [5, 5, 8, 8];
      if (modeId === "towers") {
        // Ghost Colony : deux tours de commandement (Force +1 par tour occupée).
        const towers = takePair(h => distance(h, CENTER) >= sc(2) && distance(h, CENTER) <= sc(4) && terrain.get(key(h.q, h.r)) !== "water");
        if (!towers) return null;
        commandTowers = towers;
      }
    }
    // Garnisons : 7 par camp (10 en 5 contre 5) ; la Garnison d'un camp et son image appartiennent à l'autre camp.
    const garrisons = { zeon: [], fed: [] };
    // Chaque paire est attribuée au hasard : les Garnisons d'un camp sont réparties des deux côtés du plateau.
    for (let i = 0; i < L.garrisons; i++) { const p = takePair(h => baseDistance(h) >= 2); if (!p) return null; const [a, b] = rand() < 0.5 ? p : [p[1], p[0]]; garrisons.zeon.push(a); garrisons.fed.push(b); }
    const energy = takePair(h => distance(h, CENTER) >= sc(3)); if (!energy) return null;
    const upgrades = []; for (let i = 0; i < L.upgradePairs; i++) { const p = takePair(); if (!p) return null; upgrades.push(...p); }
    upgrades.push(...(free(CENTER) ? [CENTER] : []));

    // Accessibilité : depuis chaque Base, tout doit être atteignable sans traverser de pilier.
    const blocked = h => terrain.get(key(h.q, h.r)) === "pillar";
    const reach = start => { const seen = new Set([key(start.q, start.r)]), queue = [start]; while (queue.length) { const h = queue.shift(); for (const n of neighbors(h.q, h.r)) { const k = key(n.q, n.r); if (!seen.has(k) && !blocked(n)) { seen.add(k); queue.push(n); } } } return seen; };
    const targets = [...objectives, ...garrisons.zeon, ...garrisons.fed, ...anchors, ...interactionPoints, ...commandTowers];
    for (const b of BASES.length ? BASES : carriers.map(c => c.cells[1])) { const seen = reach(b); if (!targets.every(t => seen.has(key(t.q, t.r)))) return null; }
    // Pas de couloir de tir entièrement dégagé au centre : au moins un relief près du centre.
    if (![...terrain].some(([k, kind]) => { const [q, r] = k.split(",").map(Number); return (kind === "e1" || kind === "e2" || kind === "pillar") && distance({ q, r }, CENTER) <= sc(3); })) return null;

    const list = kind => [...terrain].filter(([, v]) => v === kind).map(([k]) => k.split(",").map(Number));
    const xy = h => [h.q, h.r];
    return {
      id: `random-${seed}`, name: `Carte aléatoire n°${seed}`, theme: themeId, themeName: theme.name, seed, random: true, cols: COLS, rows: ROWS,
      featureCoordinates: {
        bases: BASES.map(b => ({ ...b })), ...(format === 5 ? { carriers: carriers.map(c => ({ team: c.team, cells: c.cells.map(xy) })) } : {}),
        garrisons: { zeon: garrisons.zeon.map(xy), fed: garrisons.fed.map(xy) },
        objectives: objectives.map(xy), energy: energy.map(xy), upgrades: upgrades.map(xy),
        interactionPoints: interactionPoints.map(xy), commandTowers: commandTowers.map(xy),
      },
      objectiveValues, supply: modeId === "supply", mode: modeId, modeName: MODES[modeId].name,
      ...(format === 5 ? { squadSize: 5, carriers: true, invalidCells: L.invalid.map(c => [...c]) } : {}),
      elevation1: list("e1"), elevation2: list("e2"), water: list("water"), impassable: list("pillar"), minovsky: list("minovsky"),
    };
  }

  // Une graine donne toujours la même carte ; si un tirage est refusé, on essaie les sous-graines suivantes.
  function generate(seed, format = 3) {
    format = Number(format) === 5 ? 5 : 3;
    const base = Math.abs(Math.floor(Number(seed) || 0)) % 1000000;
    // Mode et décor : propres à la graine, identiques pour tous ses essais (et donc en ligne et dans les sauvegardes).
    const pickFrom = (list, salt) => list[Math.floor(rng(base * 7919 + salt)() * list.length)];
    const modeId = pickFrom(Object.keys(MODES), 17), decor = pickFrom(Object.keys(DECORS), 29);
    for (let i = 0; i < 200; i++) { const map = attempt(base * 1000 + i, modeId, format); if (map) { map.id = format === 5 ? `random5-${base}` : `random-${base}`; map.name = format === 5 ? `Carte aléatoire 5 contre 5 n°${base}` : `Carte aléatoire n°${base}`; map.format = format; map.seed = base; map.decor = decor; map.decorName = DECORS[decor].name; map.decorCss = DECORS[decor].css; return map; } }
    throw new Error(`Aucune carte valide pour la graine ${base}`);
  }
  function randomSeed() { return Math.floor(Math.random() * 1000000); }
  const api = { generate, randomSeed, mirror, THEMES, MODES, DECORS };
  root.GA_MAPGEN = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
