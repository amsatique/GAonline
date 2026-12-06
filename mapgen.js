/* Cartes aléatoires : plateau de 15 × 13 cases (format de Sleeping Leviathan), généré à partir d'une graine.
   Équité : on ne dessine qu'une moitié du plateau, l'autre est son image par rotation de 180° autour de la
   case centrale (7,6). Les deux camps ont donc exactement la même carte, Bases aux deux extrémités.
   Une carte n'est retenue que si chaque Base peut rejoindre l'autre Base et chaque Objectif / Garnison. */
(function (root) {
  "use strict";
  const COLS = 15, ROWS = 13, CENTER = { q: 7, r: 6 };
  const BASES = [{ q: 7, r: 0, team: "zeon" }, { q: 7, r: 12, team: "fed" }];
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
  const inBounds = (q, r) => q >= 0 && q < COLS && r >= 0 && r < ROWS;
  // Coordonnées « odd-q » (colonnes impaires décalées vers le bas) ↔ cubiques.
  const toCube = (q, r) => { const x = q, z = r - (q - (q & 1)) / 2; return { x, z, y: -x - z }; };
  const fromCube = ({ x, z }) => ({ q: x, r: z + (x - (x & 1)) / 2 });
  const C = toCube(CENTER.q, CENTER.r);
  function mirror(q, r) { const c = toCube(q, r); return fromCube({ x: 2 * C.x - c.x, z: 2 * C.z - c.z }); }
  function distance(a, b) { const p = toCube(a.q, a.r), s = toCube(b.q, b.r); return Math.max(Math.abs(p.x - s.x), Math.abs(p.y - s.y), Math.abs(p.z - s.z)); }
  function neighbors(q, r) {
    const odd = q & 1;
    const dirs = odd ? [[0, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] : [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 0], [-1, -1]];
    return dirs.map(([dq, dr]) => ({ q: q + dq, r: r + dr })).filter(h => inBounds(h.q, h.r));
  }
  const ALL = []; for (let q = 0; q < COLS; q++) for (let r = 0; r < ROWS; r++) ALL.push({ q, r });
  // Moitié « canonique » : une case de chaque paire symétrique (la case centrale est sa propre image).
  const canonical = h => { const m = mirror(h.q, h.r); return h.q < m.q || (h.q === m.q && h.r <= m.r); };

  function attempt(seed) {
    const rand = rng(seed);
    const themeKeys = Object.keys(THEMES), themeId = themeKeys[Math.floor(rand() * themeKeys.length)], theme = THEMES[themeId];
    const terrain = new Map(); // key -> "e1" | "e2" | "water" | "pillar" | "minovsky"
    const reserved = new Set();
    for (const b of BASES) { reserved.add(key(b.q, b.r)); for (const n of neighbors(b.q, b.r)) reserved.add(key(n.q, n.r)); }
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
    for (let i = 0; i < between(rand, theme.hills); i++) hills.push(grow(pick(half), 4 + Math.floor(rand() * 5), "e1"));
    for (let i = 0; i < between(rand, theme.cores) && hills.length; i++) {
      const hill = pick(hills).filter(h => terrain.get(key(h.q, h.r)) === "e1");
      if (hill.length >= 4) grow(pick(hill), 1 + Math.floor(rand() * 2), "e2", h => terrain.get(key(h.q, h.r)) === "e1");
    }
    const flat = h => !terrain.has(key(h.q, h.r));
    for (let i = 0; i < between(rand, theme.water); i++) { const s = pick(half.filter(flat)); if (s) grow(s, 3 + Math.floor(rand() * 4), "water", flat); }
    for (let i = 0; i < between(rand, theme.minovsky); i++) { const s = pick(half.filter(flat)); if (s) grow(s, 4 + Math.floor(rand() * 4), "minovsky", flat); }
    for (let i = 0; i < between(rand, theme.pillars); i++) { const s = pick(half.filter(flat).filter(h => distance(h, CENTER) <= 5)); if (s) setPair(s, "pillar"); }

    // Éléments de jeu, toujours par paires symétriques, jamais sur un pilier ni l'un sur l'autre.
    const used = new Set(reserved);
    const free = h => !used.has(key(h.q, h.r)) && terrain.get(key(h.q, h.r)) !== "pillar";
    const takePair = (filter = () => true) => {
      const options = ALL.filter(canonical).filter(h => { const m = mirror(h.q, h.r); return key(h.q, h.r) !== key(m.q, m.r) && free(h) && free(m) && filter(h); });
      const h = pick(options); if (!h) return null;
      const m = mirror(h.q, h.r); used.add(key(h.q, h.r)); used.add(key(m.q, m.r)); return [h, m];
    };
    const baseDistance = h => Math.min(...BASES.map(b => distance(h, b)));
    // Objectifs : une paire centrale (5 PV) et une paire sur les flancs (8 PV), comme Sleeping Leviathan.
    const inner = takePair(h => distance(h, CENTER) >= 1 && distance(h, CENTER) <= 3);
    const outer = takePair(h => distance(h, CENTER) >= 4 && baseDistance(h) >= 4 && Math.abs(h.q - CENTER.q) >= 4);
    if (!inner || !outer) return null;
    const objectives = [inner[0], inner[1], outer[0], outer[1]];
    // Garnisons : 7 par camp ; la Garnison d'un camp et son image appartiennent à l'autre camp.
    const garrisons = { zeon: [], fed: [] };
    // Chaque paire est attribuée au hasard : les Garnisons d'un camp sont réparties des deux côtés du plateau.
    for (let i = 0; i < 7; i++) { const p = takePair(h => baseDistance(h) >= 2); if (!p) return null; const [a, b] = rand() < 0.5 ? p : [p[1], p[0]]; garrisons.zeon.push(a); garrisons.fed.push(b); }
    const energy = takePair(h => distance(h, CENTER) >= 3); if (!energy) return null;
    const upgrades = []; for (let i = 0; i < 4; i++) { const p = takePair(); if (!p) return null; upgrades.push(...p); }
    upgrades.push(...(free(CENTER) ? [CENTER] : []));

    // Accessibilité : depuis chaque Base, tout doit être atteignable sans traverser de pilier.
    const blocked = h => terrain.get(key(h.q, h.r)) === "pillar";
    const reach = start => { const seen = new Set([key(start.q, start.r)]), queue = [start]; while (queue.length) { const h = queue.shift(); for (const n of neighbors(h.q, h.r)) { const k = key(n.q, n.r); if (!seen.has(k) && !blocked(n)) { seen.add(k); queue.push(n); } } } return seen; };
    const targets = [...objectives, ...garrisons.zeon, ...garrisons.fed, ...BASES];
    for (const b of BASES) { const seen = reach(b); if (!targets.every(t => seen.has(key(t.q, t.r)))) return null; }
    // Pas de couloir de tir entièrement dégagé au centre : au moins un relief près du centre.
    if (![...terrain].some(([k, kind]) => { const [q, r] = k.split(",").map(Number); return (kind === "e1" || kind === "e2" || kind === "pillar") && distance({ q, r }, CENTER) <= 3; })) return null;

    const list = kind => [...terrain].filter(([, v]) => v === kind).map(([k]) => k.split(",").map(Number));
    const xy = h => [h.q, h.r];
    return {
      id: `random-${seed}`, name: `Carte aléatoire n°${seed}`, theme: themeId, themeName: theme.name, seed, random: true, cols: COLS, rows: ROWS,
      featureCoordinates: {
        bases: BASES.map(b => ({ ...b })),
        garrisons: { zeon: garrisons.zeon.map(xy), fed: garrisons.fed.map(xy) },
        objectives: objectives.map(xy), energy: energy.map(xy), upgrades: upgrades.map(xy),
      },
      objectiveValues: [5, 5, 8, 8],
      elevation1: list("e1"), elevation2: list("e2"), water: list("water"), impassable: list("pillar"), minovsky: list("minovsky"),
    };
  }

  // Une graine donne toujours la même carte ; si un tirage est refusé, on essaie les sous-graines suivantes.
  function generate(seed) {
    const base = Math.abs(Math.floor(Number(seed) || 0)) % 1000000;
    for (let i = 0; i < 200; i++) { const map = attempt(base * 1000 + i); if (map) { map.id = `random-${base}`; map.name = `Carte aléatoire n°${base}`; map.seed = base; return map; } }
    throw new Error(`Aucune carte valide pour la graine ${base}`);
  }
  function randomSeed() { return Math.floor(Math.random() * 1000000); }
  const api = { generate, randomSeed, mirror, THEMES };
  root.GA_MAPGEN = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
