// Serveur du jeu : fichiers statiques + salons WebSocket pour le multijoueur en ligne.
// Aucune dépendance : http, crypto et fs de Node suffisent (le protocole WebSocket est implémenté ici, RFC 6455).
//
// Salons : l'hôte envoie {t:"create"} et reçoit un code de 4 lettres + un jeton secret ; l'invité envoie
// {t:"join",code} et reçoit lui aussi un jeton. Après une coupure, chacun reprend sa place en renvoyant son jeton :
// quelqu'un qui devine le code ne peut pas prendre la place d'un joueur déconnecté. Ensuite, chaque message {t:"relay",data} est transmis tel quel à l'autre joueur du salon. Le serveur ne connaît
// rien des règles : c'est le navigateur de l'hôte qui fait tourner la partie.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(process.env.ROOT || __dirname);
const PORT = Number(process.env.PORT || 80);
const MAX_MESSAGE = 4 * 1024 * 1024;
const ROOM_TTL_MS = 30 * 60 * 1000;       // salon vide supprimé après 30 min
const ROOM_IDLE_MS = 12 * 3600 * 1000;    // salon sans aucun message supprimé après 12 h, même avec des joueurs
const MAX_ROOMS = 1000;
const MAX_CLIENTS = 400;
const MAX_FAILED_JOINS = 20;              // codes faux par connexion avant d'être déconnecté (devinette de codes)
const PING_MS = 30000;                    // connexions mortes (téléphone sorti du Wi-Fi…) détectées et libérées

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8",
};

// Liste des images et sons, avec une empreinte du contenu de chacun : le service worker la lit pour tout
// télécharger d'avance (mode hors ligne complet) et ne retélécharger que les fichiers qui ont changé.
let assetList = null;
function listAssets() {
  if (assetList) return assetList;
  const out = [], walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && TYPES[path.extname(entry.name).toLowerCase()] && !/\.txt$/i.test(entry.name)) {
        out.push({ path: path.relative(ROOT, full).split(path.sep).join("/"), hash: crypto.createHash("sha1").update(fs.readFileSync(full)).digest("hex").slice(0, 12), size: fs.statSync(full).size });
      }
    }
  };
  try { walk(path.join(ROOT, "assets")); } catch { /* pas de dossier assets */ }
  assetList = JSON.stringify(out.sort((a, b) => a.path.localeCompare(b.path)));
  return assetList;
}

// Une requête malformée (« /% », « // », octet nul…) ne doit jamais faire tomber le serveur.
function serveStatic(req, res) {
  try { serveStaticUnsafe(req, res); }
  catch { if (!res.headersSent) res.writeHead(400, { "content-type": "text/plain" }); res.end("Requête invalide"); }
}
function serveStaticUnsafe(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { allow: "GET, HEAD" }); res.end(); return; }
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/healthz") { res.writeHead(200, { "content-type": "text/plain" }); res.end("ok"); return; }
  if (url.pathname === "/asset-list.json") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-cache" }); res.end(listAssets()); return; }
  let rel = decodeURIComponent(url.pathname);
  if (rel.includes("\0")) throw new Error("octet nul");
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(ROOT, "." + rel);
  if (!file.startsWith(ROOT + path.sep) || /\/\.|server\.js$/.test(rel)) { res.writeHead(404); res.end(); return; }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404, { "content-type": "text/plain" }); res.end("Introuvable"); return; }
    const ext = path.extname(file).toLowerCase();
    // La page et le service worker doivent toujours être revalidés ; le reste est versionné (?v=…) ou stable.
    const fresh = ext === ".html" || rel.endsWith("/sw.js");
    res.writeHead(200, { "content-type": TYPES[ext] || "application/octet-stream", "content-length": stat.size,
      "cache-control": fresh ? "no-cache" : "public, max-age=3600", "x-content-type-options": "nosniff" });
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  });
}

// ---- WebSocket minimal ----------------------------------------------------------------------------
function frame(text) {
  const payload = Buffer.from(text);
  const n = payload.length;
  const head = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); return h; })();
  return Buffer.concat([head, payload]);
}
function control(opcode, payload = Buffer.alloc(0)) { return Buffer.concat([Buffer.from([0x80 | opcode, payload.length]), payload]); }

const clients = new Set();
function upgrade(req, socket) {
  try { upgradeUnsafe(req, socket); } catch { socket.destroy(); }
}
function upgradeUnsafe(req, socket) {
  socket.on("error", () => socket.destroy());
  // Les sockets HTTP restent « à moitié ouvertes » quand le client part sans trame de fermeture (onglet tué,
  // téléphone mis en veille) : sans ceci, sa place dans le salon n'était jamais libérée.
  socket.on("end", () => socket.destroy());
  const key = req.headers["sec-websocket-key"];
  if (!key || new URL(req.url, "http://x").pathname !== "/ws" || clients.size >= MAX_CLIENTS) { socket.destroy(); return; }
  const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  const client = { socket, room: null, role: null, alive: true, failedJoins: 0, send: text => { if (!socket.destroyed) socket.write(frame(text)); } };
  clients.add(client);
  let buffer = Buffer.alloc(0), parts = [], partsSize = 0;
  socket.on("data", chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const fin = buffer[0] & 0x80, opcode = buffer[0] & 0x0f, masked = buffer[1] & 0x80;
      let len = buffer[1] & 0x7f, offset = 2;
      if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); offset = 4; }
      else if (len === 127) { if (buffer.length < 10) return; len = Number(buffer.readBigUInt64BE(2)); offset = 10; }
      // Les trames d'un navigateur sont toujours masquées (RFC 6455 §5.1) ; un message ne dépasse jamais MAX_MESSAGE,
      // même découpé en plusieurs trames.
      if (!masked || len > MAX_MESSAGE || partsSize + len > MAX_MESSAGE || buffer.length > MAX_MESSAGE + 14) { socket.destroy(); return; }
      const maskAt = offset; if (masked) offset += 4;
      if (buffer.length < offset + len) return;
      let payload = buffer.subarray(offset, offset + len);
      if (masked) { const mask = buffer.subarray(maskAt, maskAt + 4); payload = Buffer.from(payload.map((b, i) => b ^ mask[i & 3])); }
      buffer = buffer.subarray(offset + len);
      if (opcode === 0x8) { socket.end(control(0x8)); return; }
      if (opcode === 0x9) { if (len <= 125) socket.write(control(0xa, payload)); continue; }
      if (opcode === 0xa) { client.alive = true; continue; }
      if (opcode === 0x1 || opcode === 0x0) {
        parts.push(payload); partsSize += len;
        if (fin) { const text = Buffer.concat(parts).toString("utf8"); parts = []; partsSize = 0; onMessage(client, text); }
      } else { socket.destroy(); return; }
    }
  });
  socket.on("close", () => { leave(client); clients.delete(client); });
}
// Ping régulier : une connexion qui ne répond plus (pong) est fermée, et sa place dans le salon libérée.
setInterval(() => {
  for (const client of clients) {
    if (!client.alive) { client.socket.destroy(); continue; }
    client.alive = false;
    if (!client.socket.destroyed) client.socket.write(control(0x9));
  }
}, PING_MS).unref();

// ---- Salons ---------------------------------------------------------------------------------------
const rooms = new Map();
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
function newCode() {
  if (rooms.size >= MAX_ROOMS) return null;
  for (let i = 0; i < 100; i++) {
    const code = Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
    if (!rooms.has(code)) return code;
  }
  return null;
}
const newToken = () => crypto.randomBytes(18).toString("base64url");
const sameToken = (a, b) => typeof a === "string" && typeof b === "string" && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function peerOf(client) { const room = rooms.get(client.room); return room ? (client.role === "host" ? room.guest : room.host) : null; }
function reply(client, msg) { client.send(JSON.stringify(msg)); }

function onMessage(client, text) {
  let msg; try { msg = JSON.parse(text); } catch { return; }
  if (!msg || typeof msg !== "object") return;
  if (msg.t === "create") {
    // L'hôte reprend son salon après une coupure (même code) seulement avec le jeton reçu à la création.
    const existing = typeof msg.code === "string" && rooms.get(msg.code);
    const resume = existing && sameToken(msg.token, existing.hostToken);
    // Ancienne connexion pas encore détectée comme morte (changement de réseau) : la nouvelle la remplace.
    if (resume && existing.host && existing.host !== client) evict(existing.host);
    leave(client);
    let room = resume ? existing : null;
    if (!room) {
      const code = newCode();
      if (!code) { reply(client, { t: "error", message: "Serveur plein, réessayez plus tard" }); return; }
      room = { code, host: null, guest: null, hostToken: newToken(), guestToken: null, touched: Date.now() };
      rooms.set(code, room);
    }
    room.host = client; room.touched = Date.now();
    Object.assign(client, { room: room.code, role: "host" });
    reply(client, { t: "created", code: room.code, token: room.hostToken, guest: !!room.guest });
    if (room.guest) reply(room.guest, { t: "peer-joined" });
    return;
  }
  if (msg.t === "join") {
    const code = String(msg.code || "").toUpperCase().trim().slice(0, 8);
    const room = rooms.get(code);
    if (room && room.guest && room.guest !== client && sameToken(msg.token, room.guestToken)) evict(room.guest);
    // Une fois un invité entré, sa place lui est réservée : seul son jeton permet de la reprendre.
    const refused = !room ? "Aucune partie avec ce code"
      : room.guest && room.guest !== client || room.guestToken && !room.guest && !sameToken(msg.token, room.guestToken) ? "Cette partie a déjà deux joueurs" : null;
    if (refused) {
      reply(client, { t: "error", message: refused });
      if (++client.failedJoins >= MAX_FAILED_JOINS) client.socket.destroy();
      return;
    }
    if (client.room !== code || client.role !== "guest") leave(client);
    if (!room.guestToken) room.guestToken = newToken();
    room.guest = client; room.touched = Date.now();
    Object.assign(client, { room: code, role: "guest" });
    reply(client, { t: "joined", code, token: room.guestToken, host: !!room.host });
    if (room.host) reply(room.host, { t: "peer-joined" });
    return;
  }
  if (msg.t === "relay" && client.room) {
    const peer = peerOf(client);
    const room = rooms.get(client.room); if (room) room.touched = Date.now();
    if (peer) peer.send(JSON.stringify({ t: "relay", data: msg.data }));
  }
}
// Retire une connexion de son salon sans prévenir l'autre joueur (elle est remplacée), puis la ferme.
function evict(old) {
  const room = rooms.get(old.room);
  if (room?.host === old) room.host = null;
  if (room?.guest === old) room.guest = null;
  old.room = null; old.socket.destroy();
}
function leave(client) {
  const room = rooms.get(client.room);
  if (!room) { client.room = null; return; }
  if (room.host === client) room.host = null;
  if (room.guest === client) room.guest = null;
  const peer = room.host || room.guest;
  if (peer) reply(peer, { t: "peer-left" });
  room.touched = Date.now();
  client.room = null;
}
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const idle = now - room.touched;
    if (!room.host && !room.guest ? idle > ROOM_TTL_MS : idle > ROOM_IDLE_MS) {
      for (const client of [room.host, room.guest]) if (client) { client.room = null; client.socket.destroy(); }
      rooms.delete(code);
    }
  }
}, 60000).unref();

const server = http.createServer(serveStatic);
server.on("clientError", (err, socket) => socket.destroy());
server.on("upgrade", upgrade);
server.listen(PORT, () => console.log(`Gundam Assemble Online : http://0.0.0.0:${PORT}/`));
