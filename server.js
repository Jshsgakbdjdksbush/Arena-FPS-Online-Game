// Arena FPS aktarma sunucusu: oda koduna gore iki telefon arasinda veri tasir.
const http = require('http');
const { WebSocketServer } = require('ws');

const rooms = new Map();   // kod -> odayi kuranin kontrol baglantisi
const waiting = new Map(); // baglanti no -> katilan oyuncu
const open = new Map();    // eslesmeye acik odalar: kod -> {key, son zaman}
let next = 1;

const server = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x');
  if (url.pathname === '/match') { // dereceli eslesme: bekleyen oda var mi?
    const key = url.searchParams.get('key');
    for (const [room, o] of open) {
      if (o.until < Date.now()) open.delete(room);
      else if (o.key === key) return r.end(room);
    }
    return r.end('');
  }
  r.end('Arena FPS sunucusu calisiyor\n');
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

server.on('upgrade', (req, sock, head) => {
  sock.setNoDelay(true);
  const url = new URL(req.url, 'http://x');
  const room = url.searchParams.get('room') || '';
  const id = Number(url.searchParams.get('id'));
  const path = url.pathname;
  const ok = /^\d{6}$/.test(room) && (
    (path === '/host' && !rooms.has(room)) ||
    (path === '/join' && rooms.has(room) && waiting.size < 100) ||
    (path === '/accept' && waiting.has(id) && waiting.get(id).room === room));
  if (!ok) { sock.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }

  wss.handleUpgrade(req, sock, head, ws => {
    ws.on('error', () => ws.close());
    if (path === '/host') {
      rooms.set(room, ws);
      const key = url.searchParams.get('key');
      if (key) open.set(room, { key, until: Date.now() + 22000 });
      ws.on('close', () => { rooms.delete(room); open.delete(room); });
    } else if (path === '/join') {
      const n = next++;
      const w = { ws, room, early: [], peer: null };
      waiting.set(n, w);
      const timer = setTimeout(() => { if (!w.peer) ws.close(); }, 15000);
      ws.on('message', d => w.peer ? w.peer.send(d) : (w.early.length < 50 && w.early.push(d)));
      ws.on('close', () => { clearTimeout(timer); waiting.delete(n); if (w.peer) w.peer.close(); });
      rooms.get(room).send('new:' + n);
    } else {
      const w = waiting.get(id);
      waiting.delete(id);
      w.peer = ws;
      w.early.forEach(d => ws.send(d));
      ws.on('message', d => w.ws.send(d));
      ws.on('close', () => w.ws.close());
    }
  });
});

server.listen(process.env.PORT || 10000);
