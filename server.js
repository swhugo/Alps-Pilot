const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3013;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', bin: 'application/octet-stream', jpg: 'image/jpeg', png: 'image/png' };
const FILES = ['index.html', 'three.min.js', 'touchpad.js', 'flight.js', 'trip.js', 'shapes.js', 'world.js', 'plane.js', 'jets.js', 'gate.js', 'rescue.js', 'cabin.js', 'glass.js', 'sound.js', 'game.js', ...['human', 'looks', 'pico', 'models', 'real'].map(f => `stack/${f}.js`), ...['sky_sea', 'road', 'road_n', 'road_r', 'grass', 'grass_n', 'rock', 'concrete', 'fir', 'fir_a', 'leaf', 'leaf_a'].map(f => `assets/${f}.jpg`), 'assets/europe.jpg', 'assets/world.jpg', ...['', 'bern/', 'genf/', 'lugano/', 'muenchen/', 'wien/', 'paris/', 'rom/', 'newyork/', 'losangeles/', 'tokyo/', 'barcelona/', 'amsterdam/'].flatMap(d => ['tiles.json', 'world.json', 'height.bin', 'ring.bin', 'water.png'].map(f => 'assets/' + d + f))];
http.createServer((req, res) => {
  const url = req.url.split('?')[0], name = url === '/' ? 'index.html' : url.slice(1), tile = /^assets\/(?:(?:bern|genf|lugano|muenchen|wien|paris|rom|newyork|losangeles|tokyo|barcelona|amsterdam)\/)?tiles\/\d+_\d+_\d+\.jpg$/.test(name);
  if (!tile && !FILES.includes(name)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()], 'Cache-Control': tile ? 'max-age=86400' : 'no-cache' }); res.end(data);
  });
}).listen(PORT, () => console.log(`Alps Pilot: http://localhost:${PORT}`));
