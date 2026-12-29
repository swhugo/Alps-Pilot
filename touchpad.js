'use strict';
// Finger controls for the iPad and other touch screens. The same file is used in lootcity and uboat.
// Left thumb: a joystick that presses W A S D. Right thumb: slide to look around. Plus round buttons.
// They show up when you touch the screen and go away when you use a mouse.
window.padOn = matchMedia('(pointer: coarse)').matches;
document.documentElement.classList.toggle('pad', padOn);

/* o.active()     true while the buttons should be on the screen
   o.look(dx, dy) the right thumb moved this many pixels
   o.full         key to press when the joystick is pushed all the way (or a function that gives it)
   o.tick()       called ten times a second
   o.buttons      { at: [column, row] counted from the bottom right corner, or small: true for the little row,
                    name: text or function, key: 'KeyE' or press() / release(), when(): show it?, look: true = also aims } */
function TouchPad(o) {
  const css = document.createElement('style');
  css.textContent = `html,body{touch-action:manipulation;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-text-size-adjust:100%}
  .tp{position:fixed;inset:0;z-index:20;font:700 15px 'Segoe UI',system-ui,sans-serif}.tp[hidden],.tp [hidden]{display:none!important}
  .tp div,.tp button{touch-action:none}.tpL,.tpR{position:absolute;top:0;bottom:0;left:0;width:42%}.tpR{left:42%;width:58%}
  .tpB{position:absolute;width:132px;height:132px;margin:-66px 0 0 -66px;border-radius:50%;border:3px solid #fff8;background:#0004;pointer-events:none}
  .tpB i{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:#fffb}
  .tp button{position:absolute;margin:0;padding:0;width:80px;height:80px;border-radius:50%;border:3px solid #fffa;background:#0c1626a8;color:#fff;font:inherit;line-height:1.1}
  .tp button.big{background:#b3261ecc}.tp button.down{background:#fff;color:#111}
  .tpS{position:absolute;display:flex;flex-wrap:wrap;gap:8px;pointer-events:none;${o.smallAt}}
  .tp .tpS button{position:static;pointer-events:auto;width:auto;min-width:66px;height:44px;padding:0 12px;border-radius:12px;border-width:2px}`;
  document.head.append(css);

  const make = (tag, cls, parent) => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };
  const root = make('div', 'tp', document.body), left = make('div', 'tpL', root), right = make('div', 'tpR', root);
  const base = make('div', 'tpB', root), knob = make('i', '', base), small = make('div', 'tpS', root);
  root.hidden = true;
  // a finger must not also count as a mouse click in the game
  for (const type of ['touchstart', 'touchmove', 'touchend']) root.addEventListener(type, e => e.preventDefault(), { passive: false });
  root.addEventListener('contextmenu', e => e.preventDefault());

  const send = (code, down) => document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  const down = new Set(); // joystick keys that are pressed now
  const want = codes => {
    for (const c of [...down]) if (!codes.includes(c)) { down.delete(c); send(c, false); }
    for (const c of codes) if (!down.has(c)) { down.add(c); send(c, true); }
  };

  // ----- joystick: it starts where your thumb lands -----
  let stick = null;
  const rest = () => { base.style.left = '110px'; base.style.top = 'calc(100% - 130px)'; knob.style.transform = ''; };
  rest();
  const moveStick = e => {
    let x = e.clientX - stick.x, y = e.clientY - stick.y;
    const d = Math.hypot(x, y), k = d > 56 ? 56 / d : 1;
    knob.style.transform = `translate(${x * k}px,${y * k}px)`;
    if (d < 14) return want([]);
    x /= d; y /= d;
    const codes = [];
    if (y < -.38) codes.push('KeyW'); else if (y > .38) codes.push('KeyS');
    if (x < -.38) codes.push('KeyA'); else if (x > .38) codes.push('KeyD');
    const full = typeof o.full === 'function' ? o.full() : o.full;
    if (full && d > 62) codes.push(full);
    want(codes);
  };
  const endStick = () => { if (!stick) return; stick = null; want([]); rest(); };
  let press = null; // a finger on a button in the left half
  left.onpointerdown = e => {
    if (o.grab && press === null && e.clientY < innerHeight * .62 && o.grab.down(e)) { press = e.pointerId; left.setPointerCapture(e.pointerId); return; }
    if (stick) return;
    left.setPointerCapture(e.pointerId);
    stick = { id: e.pointerId, x: Math.max(66, e.clientX), y: Math.min(innerHeight - 66, e.clientY) };
    base.style.left = stick.x + 'px'; base.style.top = stick.y + 'px';
    moveStick(e);
  };
  left.onpointermove = e => { if (e.pointerId === press) { o.grab.move(e); return; } if (stick && e.pointerId === stick.id) moveStick(e); };
  left.onpointerup = left.onpointercancel = e => { if (e.pointerId === press) { press = null; o.grab.up(e); return; } if (stick && e.pointerId === stick.id) endStick(); };

  // ----- looking around -----
  // o.grab: things in the picture that a finger can press or turn (buttons in the cockpit)
  const looks = new Map(), G = o.grab;
  const lookOn = (el, on) => {
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); looks.set(e.pointerId, { x: e.clientX, y: e.clientY, g: !!(G && G.down(e)) }); });
    el.addEventListener('pointermove', e => {
      const p = looks.get(e.pointerId);
      if (!p) return;
      if (p.g && G.move(e)) { p.x = e.clientX; p.y = e.clientY; return; }
      p.g = false;
      o.look(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, e => { const p = looks.get(e.pointerId); if (p && p.g) G.up(e); looks.delete(e.pointerId); });
  };
  lookOn(right);

  // ----- buttons -----
  const buttons = o.buttons.map(b => {
    const el = make('button', b.big ? 'big' : '', b.small ? small : root);
    el.type = 'button';
    if (b.at) { el.style.right = 22 + b.at[0] * 92 + 'px'; el.style.bottom = 46 + b.at[1] * 92 + 'px'; }
    if (b.look) lookOn(el);
    let since = 0, finger = null;
    const press = e => {
      if (finger !== null) return;
      finger = e.pointerId; since = performance.now();
      el.setPointerCapture(e.pointerId); el.classList.add('down');
      if (b.key) send(b.key, true); else b.press();
    };
    const up = () => {
      if (finger === null) return;
      finger = null; el.classList.remove('down');
      // a very quick tap still lasts long enough for the game to notice it
      const off = () => { if (finger === null) { if (b.key) send(b.key, false); else if (b.release) b.release(); } };
      const held = performance.now() - since;
      if (held < 70) setTimeout(off, 70 - held); else off();
    };
    el.addEventListener('pointerdown', press);
    for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, e => { if (e.pointerId === finger) up(); });
    return { b, el, up };
  });

  function refresh() {
    const on = padOn && o.active();
    if (root.hidden === on) root.hidden = !on;
    if (!on) { endStick(); looks.clear(); }
    for (const { b, el, up } of buttons) {
      const show = on && (!b.when || !!b.when());
      if (el.hidden === show) el.hidden = !show;
      if (!show) { up(); continue; }
      const name = typeof b.name === 'function' ? b.name() : b.name;
      if (el.textContent !== name) el.textContent = name;
    }
    if (o.tick) o.tick();
  }
  setInterval(refresh, 100);
  addEventListener('blur', () => { endStick(); buttons.forEach(x => x.up()); });
  addEventListener('pointerdown', e => {
    const touch = e.pointerType !== 'mouse';
    if (touch === padOn) return;
    window.padOn = touch;
    document.documentElement.classList.toggle('pad', touch);
    if (o.changed) o.changed();
    refresh();
  }, true);
  refresh();
}
