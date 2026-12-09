// Parties complètes IA contre IA, en temps accéléré, pour repérer les plantages et les blocages.
//
// Le jeu doit tourner (docker compose up -d), puis :
//   docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD/tests/autoplay.js":/w/autoplay.js:ro -w /w \
//     mcr.microsoft.com/playwright:v1.49.1-noble sh -c 'npm i --silent playwright@1.49.1 && node autoplay.js'
//
// Variables : GAMES (nombre de parties, défaut 10), URL (défaut http://host.docker.internal:8080/),
// SEED (graine du tirage des équipes), SQUAD_A / SQUAD_B (ids d'Unités séparés par des virgules pour forcer une équipe),
// AI_FED / AI_ZEON (hard|normal : niveau de l'IA de chaque camp, pour comparer Difficile et Normale),
// RESULTS (fichier JSON Lines où écrire le bilan de chaque partie terminée, lu par tests/balance-report.js).
const { chromium } = require('playwright');
const fs = require('fs');

const GAMES = Number(process.env.GAMES || 10);
const URL = (process.env.URL || 'http://host.docker.internal:8080/') + '?autoplay=1' + (process.env.AI_FED ? `&aiFed=${process.env.AI_FED}` : '') + (process.env.AI_ZEON ? `&aiZeon=${process.env.AI_ZEON}` : '') + (process.env.HARD_OFF ? `&hardOff=${process.env.HARD_OFF}` : '') + (process.env.HARD_K ? `&hardK=${process.env.HARD_K}` : '') + (process.env.AI_TWEAK ? `&aiTweak=${process.env.AI_TWEAK}` : '');
const SCENARIOS = ['sleeping-leviathan', 'azure-fang', 'operation-lockdown', 'operation-gravedigger', 'random'];
const STEP_MS = 400;          // temps virtuel avancé à chaque pas
const STALL_MS = 240000;      // temps virtuel sans aucun changement avant de déclarer un blocage
const MAX_MS = 3 * 3600000;   // durée virtuelle maximale d'une partie

let seed = Number(process.env.SEED || Date.now() % 100000);
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const pick = (list, n) => { const pool = list.slice(), out = []; while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]); return out; };

async function buildSquad(page, forced) {
  await page.click('#faction-select [data-faction="custom"]');
  await page.waitForSelector('[data-squad-unit]');
  const available = await page.$$eval('[data-squad-unit]:not(:disabled)', els => els.map(e => e.dataset.squadUnit));
  const squad = forced ? forced.filter(id => available.includes(id)) : pick(available, 3);
  for (const id of squad) await page.click(`[data-squad-unit="${id}"]`);
  await page.click('[data-squad-next]');
  await page.click('[data-squad-confirm]');
  return squad;
}

async function playOne(browser, index) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message.split('\n')[0]));
  await page.addInitScript(() => { try { localStorage.setItem('ga.guideSeen.v1', 'true'); } catch {} });
  await page.clock.install();
  await page.goto(URL, { waitUntil: 'load' });
  await page.clock.runFor(1500);
  await page.click('#title-one-player');
  await page.click('[data-edition="standard"]');
  await page.clock.runFor(300);
  // Ordre des écrans : terrain, puis équipes.
  const scenario = process.env.SCENARIO || SCENARIOS[Math.floor(rnd() * SCENARIOS.length)];
  await page.click(`[data-scenario="${scenario}"]`);
  await page.clock.runFor(300);
  const a = await buildSquad(page, process.env.SQUAD_A ? process.env.SQUAD_A.split(',') : null);
  await page.clock.runFor(300);
  const b = await buildSquad(page, process.env.SQUAD_B ? process.env.SQUAD_B.split(',') : null);

  let elapsed = 0, lastChange = 0, lastSignature = '', snapshot = null, outcome = 'timeout';
  while (elapsed < MAX_MS) {
    await page.clock.runFor(STEP_MS);
    elapsed += STEP_MS;
    if (errors.length) { outcome = 'error'; break; }
    if (elapsed % 2000 !== 0) continue;
    snapshot = await page.evaluate(() => window.__ga?.snapshot?.() || null);
    if (!snapshot) continue;
    if (snapshot.status === 'finished') { outcome = 'finished'; break; }
    // Écrans réservés au joueur humain (jet d'initiative, changement de Phase…) : on les valide.
    if (snapshot.modal && !snapshot.mode) {
      const button = await page.$('#game-modal.show button.primary-btn, #game-modal.show button');
      const label = button ? (await button.textContent()).trim() : '';
      if (/^(CONTINUER|Continuer|OK|Prêt)/.test(label)) await button.click({ force: true }).catch(() => {});
    }
    // Carte révélée par l'IA : le jeu attend que le joueur la ferme.
    if (snapshot.modal && /TACTIQUE RÉVÉLÉE/.test(snapshot.modal)) {
      const close = await page.$('#close-ai-tactic, #game-modal.show .modal-close');
      if (close) await close.click({ force: true }).catch(() => {});
    }
    const signature = JSON.stringify([snapshot.logSize, snapshot.tick, snapshot.active, snapshot.mode, snapshot.modal, snapshot.units]);
    if (signature !== lastSignature) { lastSignature = signature; lastChange = elapsed; }
    else if (elapsed - lastChange > STALL_MS) { outcome = 'stalled'; break; }
  }
  const summary = outcome === 'finished' ? await page.evaluate(() => window.__ga?.summary?.() || null).catch(() => null) : null;
  const trace = outcome === 'finished' ? [] : await page.evaluate(() => (window.__gaTrace || []).slice(-14)).catch(() => []);
  await page.close();
  return { index, outcome, scenario, a, b, errors, snapshot, trace, summary, minutes: Math.round(elapsed / 60000) };
}

(async () => {
  const browser = await chromium.launch();
  const summary = { finished: 0, error: 0, stalled: 0, timeout: 0 };
  console.log(`autoplay: ${GAMES} parties, graine ${seed}`);
  for (let i = 1; i <= GAMES; i++) {
    let result;
    try { result = await playOne(browser, i); }
    catch (e) { result = { index: i, outcome: 'error', errors: ['harness: ' + e.message.split('\n')[0]], a: [], b: [], scenario: '?', trace: [], snapshot: null, minutes: 0 }; }
    summary[result.outcome]++;
    const head = `#${i} ${result.outcome.toUpperCase()} · ${result.scenario} · ${result.a.join(',')} vs ${result.b.join(',')} · ${result.minutes} min virtuelles`;
    if (process.env.RESULTS) fs.appendFileSync(process.env.RESULTS, JSON.stringify({ index: i, aiFed: process.env.AI_FED || 'normal', aiZeon: process.env.AI_ZEON || 'normal', hardOff: process.env.HARD_OFF || '', hardK: process.env.HARD_K || '', aiTweak: process.env.AI_TWEAK || '', outcome: result.outcome, scenario: result.scenario, a: result.a, b: result.b, errors: result.errors, minutes: result.minutes, summary: result.summary || null }) + '\n');
    if (result.outcome === 'finished') console.log(`${head} · ${result.snapshot.vp.fed}-${result.snapshot.vp.zeon}`);
    else {
      console.log(head);
      for (const e of result.errors) console.log('   erreur :', e);
      if (result.snapshot) console.log('   état :', JSON.stringify({ phase: result.snapshot.phase, tick: result.snapshot.tick, active: result.snapshot.active, mode: result.snapshot.mode, hint: result.snapshot.modeHint, modal: result.snapshot.modal, aiBusy: result.snapshot.aiBusy, aiPerforming: result.snapshot.aiPerforming }));
      for (const line of result.trace) console.log('   journal :', line);
    }
  }
  console.log('bilan :', JSON.stringify(summary));
  await browser.close();
  process.exit(summary.error || summary.stalled || summary.timeout ? 1 : 0);
})();
