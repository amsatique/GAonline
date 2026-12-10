// Audit de l'alignement de l'interface, menu par menu, sur 5 appareils émulés (iPhone et iPad en WebKit, Android et
// ordinateur en Chromium, ordinateur en WebKit) :
//  - icônes : pour chaque petit bouton visible, l'« encre » (pixels différents du fond) doit être centrée ;
//  - rangées : deux boutons voisins de même hauteur doivent avoir le même centre vertical (à 1 px près) ;
//  - coins biseautés : aucun élément avec cadre ou fond ne doit dépasser dans un coin coupé par clip-path.
// Les écarts d'icône sont en pixels de l'appareil (×2 ou ×3 sur mobile) ; ceux des rangées en pixels CSS.
// Le jeu doit tourner (docker compose up -d), puis :
//   docker run --rm --add-host=host.docker.internal:host-gateway -v "$PWD/tests":/w -w /w \
//     mcr.microsoft.com/playwright:v1.49.1-noble sh -c 'npm i --silent playwright@1.49.1 && node ui-audit.js'
// Variables : URL (défaut http://host.docker.internal:8080/), ONLY=iphone,android… (appareils), OUT (captures, défaut /tmp/ui-audit).
// Pour chaque petit bouton visible : capture, puis boîte englobante de l'« encre » (pixels différents du fond) comparée au centre.
const { chromium, webkit, devices } = require('playwright');
const fs = require('fs');
const URL = process.env.URL || 'http://host.docker.internal:8080/';
const OUT = process.env.OUT || '/tmp/ui-audit';
fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [
  ['iphone', webkit, devices['iPhone 13']],
  ['ipad', webkit, devices['iPad Pro 11']],
  ['android', chromium, devices['Pixel 7']],
  ['desktop-chrome', chromium, { viewport: { width: 1366, height: 860 } }],
  ['desktop-safari', webkit, { viewport: { width: 1366, height: 860 } }],
];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;

async function inkOffset(page, handle) {
  const box = await handle.boundingBox(); if (!box || box.width < 8 || box.height < 8) return null;
  const png = await handle.screenshot({ animations: 'disabled' }).catch(() => null); if (!png) return null;
  return page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const { data, width: w, height: h } = x.getImageData(0, 0, img.width, img.height);
    const px = (i, j) => { const k = (j * w + i) * 4; return [data[k], data[k + 1], data[k + 2]]; };
    // fond : pixel juste à l'intérieur de la bordure, au milieu du bord gauche et haut (médiane de quelques points)
    const m = Math.max(3, Math.round(Math.min(w, h) * 0.12));
    const samples = [px(m, m), px(w - 1 - m, m), px(m, h - 1 - m), px(w - 1 - m, h - 1 - m)];
    const bg = [0, 1, 2].map(ch => samples.map(s => s[ch]).sort((a, b) => a - b)[1]);
    let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
    for (let j = m; j < h - m; j++) for (let i = m; i < w - m; i++) {
      const p = px(i, j); if (Math.abs(p[0] - bg[0]) + Math.abs(p[1] - bg[1]) + Math.abs(p[2] - bg[2]) > 90) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    }
    if (n < 4) return null;
    return { dx: +(((x0 + x1) / 2) - (w - 1) / 2).toFixed(1), dy: +(((y0 + y1) / 2) - (h - 1) / 2).toFixed(1), w, h, ink: [x1 - x0 + 1, y1 - y0 + 1] };
  }, png.toString('base64'));
}

async function audit(page, scene, rows) {
  await page.waitForTimeout(400);
  const handles = await page.$$('button, [role="button"], a.icon-btn, .icon-btn, .modal-close');
  for (const h of handles) {
    const info = await h.evaluate(el => {
      const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return null;
      if (r.width > 72 || r.height > 72) return null; // icônes : petits boutons seulement
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!top || !(el === top || el.contains(top))) return null; // caché derrière un autre calque
      const label = el.id ? '#' + el.id : (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase());
      return { label, text: (el.textContent || '').trim().slice(0, 8), w: Math.round(r.width), h: Math.round(r.height) };
    }).catch(() => null);
    if (!info) continue;
    const off = await inkOffset(page, h); if (!off) continue;
    rows.push({ scene, ...info, ...off });
  }
  // Boutons voisins (même parent, même rangée, même hauteur) : centres verticaux décalés de plus d'1 px CSS ?
  const rowIssues = await page.evaluate(() => {
    const out = [];
    const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0 ? r : null; };
    const name = el => el.id ? '#' + el.id : (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase()) + ' "' + (el.textContent || '').trim().slice(0, 14) + '"';
    const parents = new Set([...document.querySelectorAll('button, .action-btn, .primary-btn')].map(b => b.parentElement));
    for (const parent of parents) {
      const kids = [...parent.children].filter(k => k.matches('button, .action-btn, .primary-btn, a, label, input, select')).map(k => [k, vis(k)]).filter(x => x[1]);
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
        const [a, ra] = kids[i], [b, rb] = kids[j];
        const overlap = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (overlap < Math.min(ra.height, rb.height) * 0.5) continue; // pas sur la même rangée
        if (Math.abs(ra.height - rb.height) > 2) continue;
        const d = (ra.top + ra.height / 2) - (rb.top + rb.height / 2);
        if (Math.abs(d) > 1) out.push({ a: name(a), b: name(b), d: +d.toFixed(1) });
      }
    }
    return out;
  }).catch(() => []);
  for (const r of rowIssues) rows.push({ scene, row: true, ...r });
  // Coins biseautés (clip-path « calc(100% - Npx) 0, 100% Npx » en haut à droite, « Npx 100%, 0 calc(100% - Npx) » en
  // bas à gauche) : aucun élément visible avec un cadre ou un fond ne doit entrer dans le triangle coupé.
  const cornerIssues = await page.evaluate(() => {
    const out = [];
    const painted = cs => parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderRightWidth) > 0 || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') || cs.backgroundImage !== 'none';
    for (const box of document.querySelectorAll('*')) {
      const cp = getComputedStyle(box).clipPath; if (!cp || !cp.startsWith('polygon')) continue;
      const br = box.getBoundingClientRect(); if (!br.width || !br.height) continue;
      const tr = /calc\(100% - (\d+(?:\.\d+)?)px\) 0px, 100% (\d+(?:\.\d+)?)px/.exec(cp), bl = /(\d+(?:\.\d+)?)px 100%, 0px calc\(100% - (\d+(?:\.\d+)?)px\)/.exec(cp);
      for (const el of box.querySelectorAll('*')) {
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || !painted(cs)) continue;
        const name = (el.id ? '#' + el.id : (typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : el.tagName)) + ' dans ' + (box.id ? '#' + box.id : '.' + String(box.className).trim().split(/\s+/)[0]);
        if (tr) { const c = +tr[1], dx = br.right - r.right, dy = r.top - br.top; if (dx >= 0 && dy >= 0 && dx + dy < c - 0.5) out.push(name + ` (haut droite, biseau ${c}px)`); }
        if (bl) { const c = +bl[1], dx = r.left - br.left, dy = br.bottom - r.bottom; if (dx >= 0 && dy >= 0 && dx + dy < c - 0.5) out.push(name + ` (bas gauche, biseau ${c}px)`); }
      }
    }
    return [...new Set(out)].slice(0, 8);
  }).catch(() => []);
  for (const c of cornerIssues) rows.push({ scene, corner: true, c });
  await page.screenshot({ path: `${OUT}/${page.__dev}-${scene}.png` }).catch(() => {});
}

const click = async (page, sel) => { const el = await page.$(sel); if (!el) return false; await el.click({ force: true }).catch(() => {}); await page.waitForTimeout(350); return true; };

async function run([name, browserType, device]) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext({ ...device });
  const page = await ctx.newPage(); page.__dev = name;
  await page.addInitScript(() => { localStorage.setItem('ga.guideSeen.v1', 'true'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const rows = [];
  await page.goto(URL + '?debug=1', { waitUntil: 'load' }); await page.waitForTimeout(1200);
  await audit(page, 'title', rows);
  if (await click(page, '#title-sound')) { await audit(page, 'title-sound', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close], #game-modal.show .modal-close'); }
  if (await click(page, '#title-cheat')) { await audit(page, 'cheat', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close], #game-modal.show .modal-close, .modal-close'); }
  if (await click(page, '#title-guide')) { await audit(page, 'guide', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close], .modal-close'); }
  if (await click(page, '#title-stats')) { await audit(page, 'stats', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close]'); }
  if (await click(page, '#title-download-assets')) { await audit(page, 'gallery', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close]'); }
  await page.goto(URL + '?debug=1', { waitUntil: 'load' }); await page.waitForTimeout(1000);
  await click(page, '#title-two-player'); await audit(page, 'two-players', rows);
  await click(page, '[data-two="host"]'); await page.waitForTimeout(1200); await audit(page, 'invite', rows);
  await click(page, '[data-invite-close]'); await audit(page, 'online-edition', rows);
  await click(page, '[data-net-quit]'); await page.waitForTimeout(1500);
  await click(page, '#title-one-player'); await audit(page, 'edition', rows);
  await click(page, '[data-edition="standard"]'); await audit(page, 'scenario', rows);
  await click(page, '[data-scenario="sleeping-leviathan"]'); await audit(page, 'faction', rows);
  await click(page, '#faction-select [data-faction="custom"]'); await audit(page, 'squad', rows);
  for (const id of ['gm', 'ball', 'dx-gundam']) await click(page, `[data-squad-unit="${id}"]`);
  await click(page, '[data-squad-next]'); await audit(page, 'deck', rows);
  await click(page, '[data-squad-confirm]');
  await click(page, '#faction-select [data-faction="rival"]'); await page.waitForTimeout(2500);
  for (let i = 0; i < 6; i++) { if (!(await click(page, '#ready-btn:visible, #game-modal.show button.primary-btn'))) break; await page.waitForTimeout(700); }
  await audit(page, 'game', rows);
  if (await click(page, '#sound-btn')) { await audit(page, 'game-sound', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close]'); }
  if (await click(page, '#cheat-btn')) { await audit(page, 'game-cheat', rows); await page.keyboard.press('Escape'); await click(page, '#extras-overlay.show [data-extras-close], .modal-close'); }
  if (await click(page, '#iso-btn')) { await audit(page, 'game-3d', rows); await click(page, '#iso-btn'); }
  if (await click(page, '#log-toggle')) { await audit(page, 'game-log', rows); await click(page, '#log-toggle'); }
  const hex = await page.$('.hex'); if (hex) { await hex.click({ force: true }).catch(() => {}); await page.waitForTimeout(400); await audit(page, 'hexinfo', rows); }
  await browser.close();
  return { name, rows, errors };
}

(async () => {
  const report = [];
  for (const d of DEVICES) { if (only && !only.includes(d[0])) continue; try { report.push(await run(d)); } catch (e) { report.push({ name: d[0], rows: [], errors: ['harness ' + e.message.split('\n')[0]] }); } }
  fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1));
  for (const r of report) {
    console.log(`== ${r.name} (${r.rows.length} mesures) erreurs: ${r.errors.join(' | ') || 'aucune'}`);
    const seen = new Map();
    const cornerSeen = new Set(); for (const x of r.rows.filter(x => x.corner)) { if (cornerSeen.has(x.c)) continue; cornerSeen.add(x.c); console.log(`  COIN   ${x.scene.padEnd(14)} ${x.c}`); }
    const rowSeen = new Set(); for (const x of r.rows.filter(x => x.row)) { const k = x.a + '|' + x.b; if (rowSeen.has(k)) continue; rowSeen.add(k); console.log(`  RANGÉE ${x.scene.padEnd(14)} ${x.a} / ${x.b} décalage ${x.d}px`); }
    for (const x of r.rows.filter(x => !x.row && !x.corner)) { const k = x.label + '|' + x.text; const bad = Math.abs(x.dx) >= 2 || Math.abs(x.dy) >= 2; if (!bad) continue; if (!seen.has(k)) seen.set(k, x); }
    for (const x of seen.values()) console.log(`  ${x.scene.padEnd(14)} ${x.label.slice(0, 40).padEnd(40)} "${x.text}" ${x.w}x${x.h} dx=${x.dx} dy=${x.dy} ink=${x.ink.join('x')}`);
  }
})();
