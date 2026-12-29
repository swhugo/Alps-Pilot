const http = require('http'), fs = require('fs'), path = require('path'), https = require('https');
const PORT = process.env.PORT || 3013;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', bin: 'application/octet-stream', jpg: 'image/jpeg', png: 'image/png' };
const FILES = ['index.html', 'three.min.js', 'touchpad.js', 'flight.js', 'trip.js', 'anywhere.js', 'globe.js', 'shapes.js', 'buttons.js', 'world.js', 'plane.js', 'jets.js', 'gate.js', 'rescue.js', 'cabin.js', 'glass.js', 'sound.js', 'drawport.js', 'sketch.js', 'myport.js', 'career.js', 'design.js', 'office.js', 'game.js', ...['human', 'looks', 'pico', 'models', 'real'].map(f => `stack/${f}.js`), ...['sky_sea', 'road', 'road_n', 'road_r', 'grass', 'grass_n', 'rock', 'concrete', 'fir', 'fir_a', 'leaf', 'leaf_a'].map(f => `assets/${f}.jpg`), 'assets/europe.jpg', 'assets/world.jpg', 'assets/airports.json', 'assets/cities.json', ...['', 'bern/', 'genf/', 'lugano/', 'muenchen/', 'wien/', 'paris/', 'rom/', 'newyork/', 'losangeles/', 'tokyo/', 'barcelona/', 'amsterdam/'].flatMap(d => ['tiles.json', 'world.json', 'height.bin', 'ring.bin', 'water.png'].map(f => 'assets/' + d + f))];
// ----- land for "Fly anywhere": photos from space (s) and heights (t) come from the internet once and then stay in the folder cache -----
const CACHE = path.join(__dirname, 'cache'), MAX = 1.5e9, FROM = { s: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/GoogleMapsCompatible/${z}/${y}/${x}.jpg`, t: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png` };
fs.mkdirSync(CACHE, { recursive: true });
{ // not more than 1.5 GB: the oldest pieces go first
  const l = fs.readdirSync(CACHE).filter(f => /^[st]_\d+_\d+_\d+\.(jpg|png)$/.test(f)).map(f => { const s = fs.statSync(path.join(CACHE, f)); return [s.mtimeMs, s.size, f]; }).sort((a, b) => a[0] - b[0]); let sum = l.reduce((a, b) => a + b[1], 0); for (const [, n, f] of l) { if (sum < MAX) break; fs.unlinkSync(path.join(CACHE, f)); sum -= n; } }
const waiting = [], going = new Map(); let busy = 0;
const agent = new https.Agent({ keepAlive: true, maxSockets: 12 });
const load = url => new Promise((ok, no) => { const r = https.get(url, { agent, timeout: 15000, headers: { 'User-Agent': 'map-script/1.0' } }, a => { if (a.statusCode !== 200) { a.resume(); return no(new Error('status ' + a.statusCode)); } const l = []; a.on('data', d => l.push(d)); a.on('end', () => ok(Buffer.concat(l))); a.on('error', no); }); r.on('timeout', () => r.destroy(new Error('slow'))); r.on('error', no); });
const next = () => { while (busy < 12 && waiting.length) { const f = waiting.shift(); busy++; f().finally(() => { busy--; next(); }); } };
function piece(k, z, x, y) { const ext = k === 's' ? 'jpg' : 'png', id = `${k}_${z}_${x}_${y}.${ext}`, f = path.join(CACHE, id); if (going.has(id)) return going.get(id);
  const p = fs.promises.readFile(f).catch(() => new Promise((ok, no) => { waiting.push(async () => { for (let i = 0; ; i++) try { const b = await load(FROM[k](z, x, y)); await fs.promises.writeFile(f + '.part', b).then(() => fs.promises.rename(f + '.part', f)).catch(() => {}); return ok(b); } catch (e) { if (i > 1) return no(e); await new Promise(r => setTimeout(r, 400 * (i + 1))); } }); next(); })).finally(() => going.delete(id)); going.set(id, p); return p; }
http.createServer((req, res) => {
  const url = req.url.split('?')[0], name = url === '/' ? 'index.html' : url.slice(1), tile = /^assets\/(?:(?:bern|genf|lugano|muenchen|wien|paris|rom|newyork|losangeles|tokyo|barcelona|amsterdam)\/)?tiles\/\d+_\d+_\d+\.jpg$/.test(name), far = /^live\/([st])\/(\d{1,2})_(-?\d{1,6})_(\d{1,6})$/.exec(name);
  if (far) { const [z, x0, y] = far.slice(2).map(Number), n = 2 ** z, x = ((x0 % n) + n) % n; if (z > 14 || y >= n) { res.writeHead(404); return res.end('Not found'); }
    piece(far[1], z, x, y).then(b => { if (far[1] === 's' && b[0] !== 0xff) { res.writeHead(204, { 'Cache-Control': 'max-age=86400' }); return res.end(); } res.writeHead(200, { 'Content-Type': far[1] === 's' ? 'image/jpeg' : 'image/png', 'Cache-Control': 'max-age=604800' }); res.end(b); }, () => { res.writeHead(502); res.end('No internet'); }); return; }
  if (!tile && !FILES.includes(name)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()], 'Cache-Control': tile ? 'max-age=86400' : 'no-cache' }); res.end(data);
  });
}).listen(PORT, () => console.log(`Alps Pilot: http://localhost:${PORT}`));
