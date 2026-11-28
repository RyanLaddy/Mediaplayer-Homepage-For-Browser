import { state, set, on, THEMES } from './store.js';
import { nowPlaying, todayCount, demo } from './lastfm.js';
import { $, el, toast } from './dom.js';
import './palette.js';

const body = document.body;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let current = null, playing = false, accent = null, ink = '#ededed', lastId = null, busy = false, lastStat = 0;

/* ---------- look ---------- */
function paint() {
  const th = THEMES[state.theme], r = document.documentElement.style, cl = body.classList;
  ink = th?.accent ?? ((state.adaptive && accent) || '#ededed');
  r.setProperty('--accent', ink);
  r.setProperty('--bgc', th?.bg ?? '#0a0a0a');
  r.setProperty('--blur', state.blur + 'px');
  r.setProperty('--veil', th ? 0 : state.dim / 100);
  r.setProperty('--spin', state.spinSecs + 's');
  $('bg').style.backgroundImage = !th && current?.art ? `url("${current.art.replace(/"/g, '%22')}")` : 'none';
  cl.toggle('playing', playing);
  cl.toggle('nospin', !state.spin);
  cl.toggle('zen', state.zen);
  cl.toggle('no-clock', !state.showClock);
  cl.toggle('no-links', !state.showLinks);
  cl.toggle('no-recent', !state.showRecent);
}

/* Average the cover's colours (favouring saturated pixels) into a readable accent. */
const pickAccent = url => new Promise(done => {
  if (!url) return done(null);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onerror = () => done(null);
  img.onload = () => {
    try {
      const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      g.canvas.width = g.canvas.height = 24;
      g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data;
      let R = 0, G = 0, B = 0, W = 0;
      for (let i = 0; i < d.length; i += 4) {
        const w = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) ** 2 + 1;
        R += d[i] * w; G += d[i + 1] * w; B += d[i + 2] * w; W += w;
      }
      done(toHsl(R / W / 255, G / W / 255, B / W / 255));
    } catch { done(null); }
  };
  img.src = url;
});

function toHsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  let h = 0;
  if (d) h = (mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `hsl(${Math.round((h + 360) % 360)} ${Math.round(Math.min(80, Math.max(35, s * 100)))}% 68%)`;
}

/* ---------- now playing ---------- */
const ago = uts => {
  const m = Math.max(0, (Date.now() / 1000 - uts) / 60);
  return m < 1 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

function status(msg) {
  const text = msg ?? (!current ? 'Not connected. Open the menu to add your Last.fm details.'
    : playing ? 'Now playing' : current.at ? `Last played · ${ago(current.at)}` : 'Last played');
  $('statusText').textContent = (state.demo && !msg ? 'Demo · ' : '') + text;
  document.title = current ? `${playing ? '♪ ' : ''}${current.name} – ${current.artist}` : 'Home';
}

function fill() {
  const u = current?.art ? `url("${current.art}")` : 'none';
  $('title').textContent = current?.name ?? 'Nothing playing';
  $('artist').textContent = current?.artist ?? '';
  $('album').textContent = current?.album ?? '';
  $('label').style.backgroundImage = $('sleeve').style.backgroundImage = u;
}

async function show({ now, recent }) {
  playing = !!now?.playing;
  current = now;
  $('recent').replaceChildren(...recent.map(t => el('li', {}, `${t.artist} – ${t.name}`)));
  const id = now ? `${now.name}|${now.artist}|${now.art}` : '';
  if (id !== lastId) {
    const first = lastId === null;
    lastId = id;
    if (!first) { body.classList.add('swap'); await sleep(260); }
    accent = await pickAccent(now?.art);
    fill();
    body.classList.remove('swap');
  }
  status();
  paint();
}

async function poll() {
  if (busy) return;
  busy = true;
  try {
    if (state.demo) await show(demo());
    else if (!state.user || !state.key) await show({ now: null, recent: [] });
    else {
      await show(await nowPlaying(state));
      if (Date.now() - lastStat > 60000) {
        lastStat = Date.now();
        todayCount(state).then(n => { $('today').textContent = `${n} scrobble${n === 1 ? '' : 's'} today`; }).catch(() => {});
      }
    }
    if (state.demo) $('today').textContent = '';
  } catch (e) { status(e.message); }
  finally { busy = false; }
}
(function loop() { poll(); setTimeout(loop, document.hidden ? 15000 : 4000); })();

/* ---------- clock + links ---------- */
function tick() {
  const d = new Date(), h = d.getHours();
  $('hi').textContent = state.name ? `${h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${state.name}` : '';
  $('time').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !state.clock24 });
  $('date').textContent = d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}
setInterval(tick, 1000);

function renderLinks() {
  $('links').replaceChildren(...state.links.map(l => {
    let host = '';
    try { host = new URL(l.u).hostname; } catch {}
    const img = el('img', { alt: '', src: `https://www.google.com/s2/favicons?sz=64&domain=${host}` });
    const ic = el('span', { className: 'ic' }, img);
    img.onerror = () => { img.remove(); ic.textContent = l.n[0].toUpperCase(); };
    return el('a', { href: l.u }, ic, el('span', {}, l.n));
  }));
}

/* ---------- motion: tilt, parallax, visualizer ---------- */
const cv = $('viz'), g = cv.getContext('2d'), N = 56, lv = new Float32Array(N);
let mx = 0, my = 0, cx = 0, cy = 0, awake;

function wake() {
  body.classList.add('awake');
  clearTimeout(awake);
  awake = setTimeout(() => body.classList.remove('awake'), 2500);
}
addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, wake, { passive: true }));

function drawViz(t) {
  cv.width = innerWidth; cv.height = 160; // also clears
  if (state.viz === 'off') return;
  const beat = Math.abs(Math.sin(t / 600 * Math.PI * .8)) ** 6, bw = cv.width / N;
  for (let i = 0; i < N; i++) {
    const target = playing ? ((Math.sin(t / 230 + i * .7) + Math.sin(t / 410 + i * 1.7) + 2) / 4 * .6 + beat * .4) * (1 - i / N * .5) : 0;
    lv[i] += (target - lv[i]) * .12;
  }
  g.fillStyle = g.strokeStyle = ink;
  if (state.viz === 'wave') {
    g.lineWidth = 3; g.beginPath();
    for (let i = 0; i < N; i++) { const y = 80 + Math.sin(i * .5 + t / 300) * lv[i] * 70; i ? g.lineTo(i * bw + bw / 2, y) : g.moveTo(bw / 2, y); }
    g.stroke();
  } else for (let i = 0; i < N; i++) { const h = lv[i] * 150; g.beginPath(); g.roundRect(i * bw + 1.5, 160 - h, bw - 3, h, 3); g.fill(); }
}

function frame(t) {
  cx += (mx - cx) * .08; cy += (my - cy) * .08;
  const k = calm ? 0 : 1, lift = Math.sin(t / 1400) * 6 * k;
  $('deck').style.transform = `translateY(${lift}px) rotateX(${-cy * state.tilt * k}deg) rotateY(${cx * state.tilt * k}deg)`;
  $('bg').style.translate = `${-cx * 24 * k}px ${-cy * 24 * k}px`;
  drawViz(t);
  requestAnimationFrame(frame);
}

/* ---------- wiring ---------- */
$('title').onclick = () => current && navigator.clipboard.writeText(`${current.artist} – ${current.name}`).then(() => toast('Track copied'), () => {});

on((s, patch) => {
  if ('links' in patch) renderLinks();
  if ('user' in patch || 'key' in patch || 'demo' in patch) { lastId = null; poll(); }
  paint(); tick();
});

paint(); tick(); renderLinks(); wake();
requestAnimationFrame(frame);
if (!state.seen) { toast('Press Ctrl K (or just start typing) to search and change settings'); set({ seen: true }); }
