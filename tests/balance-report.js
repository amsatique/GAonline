// Rapport d'équilibrage à partir des parties IA contre IA de tests/autoplay.js (variable RESULTS).
//
//   node tests/balance-report.js resultats.jsonl [autres.jsonl…]  > rapport.md
//
// Taux de victoire par camp, par scénario, par Unité et par carte Tactique, avec un intervalle de confiance
// (Wilson, 95 %) pour ne pas sur-interpréter les petits échantillons. Les signaux d'alerte en fin de rapport
// pointent ce qui ressemble plus à un bug qu'à un déséquilibre : cartes jamais jouées alors qu'elles sont
// souvent en main, Unités jamais déployées, parties plantées ou bloquées.
const fs = require('fs');
const path = require('path');

const files = process.argv.slice(2);
if (!files.length) { console.error('usage : node tests/balance-report.js resultats.jsonl…'); process.exit(2); }
const lines = files.flatMap(f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)));

// Noms lisibles des Unités et des cartes (data.js est un script navigateur : on l'évalue dans un bac à sable).
const names = { unit: {}, card: {} };
try {
  const D = require(path.join(__dirname, '..', 'data.js'));
  for (const u of D.units || []) names.unit[u.id] = u.role && !u.name.includes(u.role) ? `${u.name} [${u.role}]` : u.name;
  for (const c of D.tactics || []) names.card[c.id] = c.name;
} catch { /* noms indisponibles : on garde les ids */ }

const wilson = (k, n) => {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
};
const pct = x => `${Math.round(x * 100)} %`;
const out = [];
const p = s => out.push(s);

const finished = lines.filter(l => l.outcome === 'finished' && l.summary);
const broken = lines.filter(l => l.outcome !== 'finished');
p(`# Rapport d'équilibrage — ${lines.length} parties IA contre IA`);
p('');
p(`- Terminées : ${finished.length} · plantées : ${broken.filter(l => l.outcome === 'error').length} · bloquées : ${broken.filter(l => l.outcome === 'stalled').length} · trop longues : ${broken.filter(l => l.outcome === 'timeout').length}`);
const ties = finished.filter(l => l.summary.vp.fed === l.summary.vp.zeon).length;
const fedWins = finished.filter(l => l.summary.winner === 'fed').length;
const [lo, hi] = wilson(fedWins, finished.length);
p(`- Joueur 1 (camp « fed ») gagne ${pct(fedWins / (finished.length || 1))} des parties (IC 95 % : ${pct(lo)}–${pct(hi)}) · égalités de PV : ${ties} (départagées par le dernier camp activé)`);
p(`- Écart moyen de PV : ${(finished.reduce((s, l) => s + Math.abs(l.summary.vp.fed - l.summary.vp.zeon), 0) / (finished.length || 1)).toFixed(1)}`);
p('');

const mixed = finished.filter(l => l.aiFed && l.aiZeon && l.aiFed !== l.aiZeon);
if (mixed.length) {
  const hardWins = mixed.filter(l => (l.aiFed === 'hard' ? 'fed' : 'zeon') === l.summary.winner).length;
  const [hl, hh] = wilson(hardWins, mixed.length);
  const hardVp = mixed.reduce((x, l) => x + l.summary.vp[l.aiFed === 'hard' ? 'fed' : 'zeon'], 0) / mixed.length;
  const normalVp = mixed.reduce((x, l) => x + l.summary.vp[l.aiFed === 'hard' ? 'zeon' : 'fed'], 0) / mixed.length;
  p('## IA Difficile contre IA Normale');
  p('');
  p(`- ${mixed.length} parties : la Difficile gagne ${pct(hardWins / mixed.length)} (IC 95 % : ${pct(hl)}–${pct(hh)}) · PV moyens Difficile ${hardVp.toFixed(1)} / Normale ${normalVp.toFixed(1)}`);
  for (const side of ['fed', 'zeon']) {
    const list = mixed.filter(l => (l.aiFed === 'hard' ? 'fed' : 'zeon') === side);
    if (list.length) p(`- Difficile en ${side === 'fed' ? 'joueur 1' : 'joueur 2'} : ${pct(list.filter(l => l.summary.winner === side).length / list.length)} sur ${list.length} parties`);
  }
  p('');
}
p('## Par scénario');
p('');
p('| Scénario | Parties | Victoires J1 | PV moyens J1 / J2 | Durée virtuelle moy. |');
p('|---|---:|---:|---:|---:|');
const byScenario = {};
for (const l of finished) (byScenario[/^random-/.test(l.summary.scenario) ? 'cartes aléatoires' : l.summary.scenario] ||= []).push(l);
for (const [id, list] of Object.entries(byScenario).sort()) {
  const w = list.filter(l => l.summary.winner === 'fed').length;
  const avg = side => (list.reduce((s, l) => s + l.summary.vp[side], 0) / list.length).toFixed(1);
  p(`| ${id} | ${list.length} | ${pct(w / list.length)} | ${avg('fed')} / ${avg('zeon')} | ${Math.round(list.reduce((s, l) => s + l.minutes, 0) / list.length)} min |`);
}
p('');

// Par Unité : une Unité présente plusieurs fois (Mass Produced) compte une seule fois par partie.
const unitStats = {};
for (const l of finished) {
  for (const team of ['fed', 'zeon']) {
    const mine = l.summary.units.filter(u => u.team === team);
    const ids = [...new Set(mine.map(u => u.id))];
    const won = l.summary.winner === team;
    for (const id of ids) {
      const s = (unitStats[id] ||= { games: 0, wins: 0, copies: 0, destroyed: 0, neverDeployed: 0, hpLeft: 0, tracked: true });
      const copies = mine.filter(u => u.id === id);
      s.games++; if (won) s.wins++;
      s.copies += copies.length;
      // Une Unité détruite retourne en réserve avec tous ses HP : seul le compteur `defeated` (récent) le dit.
      if (copies.some(u => u.defeated === undefined)) s.tracked = false;
      s.destroyed += copies.reduce((x, u) => x + (u.defeated || 0), 0);
      s.neverDeployed += copies.filter(u => u.zone === 'reserve' && !u.defeated).length;
      s.hpLeft += copies.reduce((x, u) => x + Math.max(0, u.hp) / (u.maxHp || 1), 0);
    }
  }
}
const table = (title, stats, label, extraHead, extra) => {
  p(`## ${title}`);
  p('');
  p(`| ${label} | Parties | Victoires | IC 95 % | ${extraHead.join(' | ')} |`);
  p(`|---|---:|---:|---|${extraHead.map(() => '---:').join('|')}|`);
  const rows = Object.entries(stats).sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games);
  for (const [id, s] of rows) {
    const [l, h] = wilson(s.wins, s.games);
    p(`| ${id}${names[label === 'Unité' ? 'unit' : 'card'][id] ? ` — ${names[label === 'Unité' ? 'unit' : 'card'][id]}` : ''} | ${s.games} | ${pct(s.wins / s.games)} | ${pct(l)}–${pct(h)} | ${extra(s).join(' | ')} |`);
  }
  p('');
};
table('Par Unité', unitStats, 'Unité', ['Destructions / partie', 'HP restants moy.', 'En réserve à la fin'],
  s => [s.tracked ? (s.destroyed / s.copies).toFixed(2) : 'n.c.', pct(s.hpLeft / s.copies), s.tracked ? pct(s.neverDeployed / s.copies) : 'n.c.']);

// Par carte : présence dans le paquet, et parties où elle a été jouée.
const cardStats = {};
for (const l of finished) {
  for (const team of ['fed', 'zeon']) {
    const won = l.summary.winner === team;
    for (const id of l.summary.decks[team] || []) {
      const s = (cardStats[id] ||= { games: 0, wins: 0, played: 0, playedWins: 0 });
      s.games++; if (won) s.wins++;
      if ((l.summary.played[team] || []).includes(id)) { s.played++; if (won) s.playedWins++; }
    }
  }
}
table('Par carte Tactique (présente dans le paquet)', cardStats, 'Carte', ['Jouée', 'Victoires quand jouée'],
  s => [`${s.played}/${s.games}`, s.played ? pct(s.playedWins / s.played) : '—']);

const abilities = {};
for (const l of finished) for (const [name, n] of Object.entries(l.summary.abilities || {})) abilities[name] = (abilities[name] || 0) + n;
if (Object.keys(abilities).length) {
  p('## Capacités de Commandement utilisées par l\'IA');
  p('');
  p(Object.entries(abilities).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} (${n})`).join(' · '));
  p('');
}
p('## Signaux d\'alerte');
p('');
const alerts = [];
for (const [id, s] of Object.entries(unitStats)) {
  const [l, h] = wilson(s.wins, s.games);
  if (s.games >= 15 && (l > .5 || h < .5)) alerts.push(`Unité **${id}** : ${pct(s.wins / s.games)} de victoires sur ${s.games} parties — écart significatif (IC ${pct(l)}–${pct(h)}).`);
  if (s.tracked && s.copies >= 8 && s.neverDeployed / s.copies > .3) alerts.push(`Unité **${id}** : jamais déployée dans ${pct(s.neverDeployed / s.copies)} des cas — l'IA ne sait peut-être pas la faire entrer.`);
}
for (const [id, s] of Object.entries(cardStats)) {
  const [l, h] = wilson(s.wins, s.games);
  if (s.games >= 15 && (l > .5 || h < .5)) alerts.push(`Carte **${id}** : ${pct(s.wins / s.games)} de victoires sur ${s.games} paquets — écart significatif (IC ${pct(l)}–${pct(h)}).`);
  if (s.games >= 10 && s.played === 0) alerts.push(`Carte **${id}** : jamais jouée sur ${s.games} paquets — l'IA ne l'utilise pas, ou sa condition n'est jamais remplie.`);
}
const errorKinds = {};
for (const l of broken) for (const e of (l.errors.length ? l.errors : [l.outcome])) errorKinds[e] = (errorKinds[e] || 0) + 1;
for (const [e, n] of Object.entries(errorKinds)) alerts.push(`${n} partie(s) : ${e}`);
if (!alerts.length) p('Aucun.');
for (const a of alerts) p(`- ${a}`);
console.log(out.join('\n'));
