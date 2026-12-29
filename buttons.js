'use strict';
// Every button, switch, knob and lever in the cockpit can be clicked, with the mouse or a finger.
// A panel is a flat picture. on() remembers where its buttons are. The game says what a button does.
window.Buttons = (() => {
const T = THREE, clamp = (v, a, b) => v < a ? a : v > b ? b : v, m4 = new T.Matrix4(), v3 = new T.Vector3();
const JUNK = /^(ON|OFF|AUTO|ALL|RUN|MIC|LOCK|MAX|MED|LO|IDLE|TOGA|FLX|FLEX|CLB|CLIMB|REV|FULL|UP|DOWN|PUSH|ENT)$/;
// writes down every word that a panel shows, so that a button knows its name
const rec = (c, tx, f) => { const old = c.fillText; c.fillText = function (t, x, y, ...r) { tx.push([String(t).trim(), x, y]); old.call(c, t, x, y, ...r); }; f(); delete c.fillText; };
// log: ['b', x, y, w, h, key] button, ['k', x, y, r] knob, ['t', x, y, r, up] switch, ['p', x, y, w, h] plate, ['s', x, y, w, h] small screen
function on(mesh, { w, h, x0 = 0, y0 = 0, uw, uh, log, tx = [], tex = null, redraw = null, name = '' }) {
  const plates = log.filter(e => e[0] === 'p'), words = tx.filter(t => /[A-Z]{2}|^[A-Z]\/[A-Z]/.test(t[0]) && !JUNK.test(t[0]) && t[0] !== Craft.REG && t[0] !== 'DOORS OK' && !log.some(e => e[0] === 's' && t[1] >= e[1] && t[1] <= e[1] + e[3] && t[2] >= e[2] && t[2] <= e[2] + e[4])), pics = log.filter(e => e[0] === 's'), spots = [];
  const inside = (e, x, y) => x >= e[1] && x <= e[1] + e[3] && y >= e[2] && y <= e[2] + e[4];
  const but = log.filter(e => e[0] === 'b' && !e[5]), free = words.filter(t => !but.some(b => inside(b, t[1], t[2])));
  for (const e of log) { if (!'bkt'.includes(e[0])) continue; const b = e[0] === 'b', s = b ? { k: 'b', x: e[1], y: e[2], w: e[3], h: e[4] } : { k: e[0], x: e[1] - e[3] * 1.4, y: e[2] - e[3] * 1.4, w: e[3] * 2.8, h: e[3] * 2.8 }; s.e = e; s.cx = s.x + s.w / 2; s.cy = s.y + s.h / 2; if (b && e[5]) { s.key = e[5]; s.name = e[5] === ' ' ? 'Clear' : 'Key ' + e[5]; }
    const near = b && pics.some(q => Math.abs(s.cy - q[2] - q[4] / 2) < q[4] / 2 && Math.min(Math.abs(s.cx - q[1]), Math.abs(s.cx - q[1] - q[3])) < 24); if (near && !s.name) s.name = 'COMPUTER';
    const p = plates.filter(p => inside(p, s.cx, s.cy)).sort((a, b) => a[3] * a[4] - b[3] * b[4])[0]; s.p = p; if (!s.name) { const own = b && words.find(t => inside(e, t[1], t[2])), l = p ? free.filter(t => inside(p, t[1], t[2])) : free; l.sort((a, b) => Math.hypot(a[1] - s.cx, a[2] - s.cy) - Math.hypot(b[1] - s.cx, b[2] - s.cy)); s.name = own ? own[0] : l.length ? l[0][0] : name || { b: 'Button', k: 'Knob', t: 'Switch' }[s.k]; } s.up = e[4]; spots.push(s); }
  mesh.userData.hit = { w, h, x0, y0, uw, uh, spots, tex, redraw, pics }; return spots; }
// the small green light of a button that is on
const light = (c, s) => { if (s.k !== 'b' || s.key || s.on === undefined) return; c.fillStyle = s.on ? '#4dff72' : '#262b30'; c.fillRect(s.x + s.w * .14, s.y + s.h * .74, s.w * .72, Math.max(1, s.h * .17)); };
const lights = (mesh, c) => { const H = mesh.userData.hit; if (H) for (const s of H.spots) if (s.on !== undefined && !s.own) light(c, s); };
// moves the real knob or switch
const spin = (s, a) => { const e = s.e; if (!e || !e.im) { if (s.o) s.o.rotation.z -= a; return; } e.im.getMatrixAt(e.n, m4); m4.multiply(new T.Matrix4().makeRotationY(-a)); e.im.setMatrixAt(e.n, m4); e.im.instanceMatrix.needsUpdate = true; };
const flip = s => { const e = s.e; if (s.flip) s.flip(); else if (e && e.im) spin(s, Math.PI); };
const show = (mesh, s) => { const H = mesh.userData.hit; if (H.tex) { light(H.tex.image.getContext('2d'), s); H.tex.needsUpdate = true; } else if (H.redraw) H.redraw(); };

// o: canvas, cam, room() the cockpit or null, push(s) and turn(s, d) do something and give back a text, drag(l, dy) pulls a lever
function make(o) {
  const ray = new T.Raycaster(), p2 = new T.Vector2(), tip = document.createElement('div'), b = document.createElement('b'), sp = document.createElement('span'); tip.id = 'tip'; tip.hidden = true; tip.append(b, sp); document.body.append(tip);
  const frame = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.7, .25), transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, fog: false, toneMapped: false })); frame.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(72), 3)); frame.renderOrder = 999; frame.frustumCulled = false; let hot = null, held = null, gone = 0, last = '';
  const list = K => K.userData.hits || (K.userData.hits = (() => { const l = []; K.traverse(m => { if (m.userData.hit) l.push(m); }); return l; })());
  // what is under the pointer: levers first, then the nearest button of the panel in front
  function find(x, y, touch) { const K = o.room(); if (!K) return null; const r = o.canvas.getBoundingClientRect(), W = r.width, H = r.height; p2.set((x - r.left) / W * 2 - 1, 1 - (y - r.top) / H * 2); o.cam.updateMatrixWorld(); let best = null, bd = touch ? 34 : 24;
    for (const l of K.userData.levers || []) { l.o.getWorldPosition(v3); v3.project(o.cam); if (v3.z > 1 || v3.z < -1) continue; const d = Math.hypot((v3.x - p2.x) * W / 2, (v3.y - p2.y) * H / 2); if (d < bd) { bd = d; best = { lever: l, s: l }; } } if (best) return best;
    ray.setFromCamera(p2, o.cam); const h = ray.intersectObjects(list(K), false)[0]; if (!h) return null; const m = h.object, Q = m.userData.hit, q = m.worldToLocal(h.point.clone()), k = Q.uw / Q.w, ux = Q.x0 + (q.x + Q.w / 2) * k, uy = Q.y0 + (Q.h / 2 - q.y) * Q.uh / Q.h, tol = (touch ? 15 : 4) * 2 * h.distance * Math.tan(o.cam.fov * Math.PI / 360) / H * k; let s = null, sd = tol;
    for (const e of Q.spots) { const d = Math.hypot(Math.max(e.x - ux, 0, ux - e.x - e.w), Math.max(e.y - uy, 0, uy - e.y - e.h)) || -1; if (d < sd || d === sd && !s) { sd = d; s = e; } } return s ? { m, s, side: ux < s.cx ? -1 : 1 } : null; }
  function mark(f, down) { const s = f && f.s; if (f && f.m) { const Q = f.m.userData.hit, X = x => (x - Q.x0) / Q.uw * Q.w - Q.w / 2, Y = y => Q.h / 2 - (y - Q.y0) / Q.uh * Q.h, x0 = X(s.x) - .001, x1 = X(s.x + s.w) + .001, y0 = Y(s.y + s.h) - .001, y1 = Y(s.y) + .001, t = down ? .0022 : .0013, a = []; for (const [p, q, u, v] of [[x0 - t, y0 - t, x1 + t, y0], [x0 - t, y1, x1 + t, y1 + t], [x0 - t, y0, x0, y1], [x1, y0, x1 + t, y1]]) a.push(p, q, .004, u, q, .004, u, v, .004, p, q, .004, u, v, .004, p, v, .004); frame.geometry.attributes.position.array.set(a); frame.geometry.attributes.position.needsUpdate = true; if (frame.parent !== f.m) f.m.add(frame); frame.visible = true; } else frame.visible = false; }
  const help = s => s.help || (s.k === 'k' ? padOn ? 'Tap left or right, or hold' : 'Click left or right, or use the wheel' : s.drag ? 'Pull it up or down' : '');
  function write(x, y, a, c, low) { const t = a + '|' + c; if (t !== last) { last = t; b.textContent = a; sp.textContent = c; sp.hidden = !c; } tip.hidden = false; const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = clamp(x - w / 2, 6, innerWidth - w - 6) + 'px'; tip.style.top = (low || y - h - 26 < 6 ? y + 30 : y - h - 26) + 'px'; }
  const text = s => { const v = o.value ? o.value(s) : ''; return s.name + (v ? ': ' + v : s.on !== undefined && !s.key ? s.on ? ': on' : ': off' : ''); };
  const clear = () => { if (!hot && tip.hidden) return; hot = null; mark(null); tip.hidden = true; o.canvas.style.cursor = ''; };
  function hover(x, y) { if (held) return; const f = find(x, y, false); if (!f) { if (gone < performance.now()) clear(); return; } if (!hot || hot.s !== f.s) mark(f); hot = f; gone = 0; o.canvas.style.cursor = 'pointer'; write(x, y, text(f.s), help(f.s), f.s.k === 'k'); }
  const turn = (f, d) => { spin(f.s, d * .3); const t = o.turn(f.s, d); write(held ? held.x : f.x, held ? held.y : f.y, t || text(f.s), help(f.s), true); };
  function press(f, x, y) { const s = f.s; let t = o.push(s); if (t === undefined) { s.on = !s.on; if (f.m) { if (s.k === 't') flip(s); show(f.m, s); } t = text(s) + (o.about ? o.about(s) : ''); } else if (s.k === 't') flip(s); write(x, y, t || text(s), ''); gone = performance.now() + 2600; last = ''; }
  return { find, clear, hover, press,
    down(e) { const touch = e.pointerType !== 'mouse', f = find(e.clientX, e.clientY, touch); if (!f) { clear(); return false; } held = { ...f, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId, t: 0, n: 0, moved: false, acc: 0 }; hot = f; mark(f, true); if (f.s.k === 'k') { o.click(); turn(held, f.side); held.n = 1; } else write(held.x, held.y, text(f.s), help(f.s)); return true; },
    // gives back false when the finger wants to look around, not to press
    move(e) { const h = held; if (!h || h.id !== e.pointerId) return false; const dx = e.clientX - h.sx, dy = e.clientY - h.sy; h.x = e.clientX; h.y = e.clientY; if (h.s.k === 'k') { if (!h.moved && Math.hypot(dx, dy) > 12) { h.moved = true; h.q = dx - dy; } if (h.moved) { const q = dx - dy, n = Math.trunc((q - h.q) / 9); if (n) { h.q += n * 9; turn(h, n); } } return true; } if (h.s.drag) { if (Math.abs(dy) > 5) h.moved = true; if (h.moved) { const t = h.s.drag(e.clientY - (h.ly ?? h.sy), h); h.ly = e.clientY; write(h.x, h.y, t || text(h.s), help(h.s)); } return true; } if (Math.hypot(dx, dy) > 9) { held = null; clear(); return false; } return true; },
    up(e) { const h = held; if (!h || h.id !== e.pointerId) return; held = null; mark(h); if (h.s.k !== 'k' && !h.moved && e.type === 'pointerup') { o.click(); press(h, h.x, h.y); } gone = performance.now() + 2600; },
    wheel(e) { const f = find(e.clientX, e.clientY, false); if (!f || f.s.k !== 'k' && !f.s.drag) return false; f.x = e.clientX; f.y = e.clientY; if (f.s.drag) write(f.x, f.y, f.s.drag(Math.sign(e.deltaY) * 24, { q: 0, ly: 0 }) || text(f.s), help(f.s)); else turn(f, -Math.sign(e.deltaY) * (e.shiftKey ? 10 : 1)); hot = f; mark(f); gone = performance.now() + 1500; return true; },
    // hold a knob: it turns by itself, faster and faster
    tick(dt) { if (held && held.s.k === 'k' && !held.moved) { held.t += dt; const wait = held.n < 2 ? .4 : held.n < 12 ? .09 : .07; if (held.t > wait) { held.t = 0; held.n++; turn(held, held.side * (held.n > 45 ? 10 : held.n > 16 ? 5 : 1)); } } if (!held && gone && performance.now() > gone && !tip.hidden) { gone = 0; clear(); } if (!o.room() && (hot || held || !tip.hidden)) { held = null; clear(); } }, get held() { return held; } }; }
return { on, rec, light, lights, spin, make }; })();
