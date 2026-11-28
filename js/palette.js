/* Command palette (Ctrl/⌘ K, or just start typing) and the settings window. */
import { state, set, reset, SCHEMA, ENGINES } from './store.js';
import { $, el, toast } from './dom.js';

const pal = $('palette'), inp = $('pq'), list = $('plist'), sheet = $('sheet');
const label = v => ENGINES[v]?.[0] ?? v[0].toUpperCase() + v.slice(1);
$('hintkey').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

/* ---------- search + commands ---------- */
function search(q) {
  const isUrl = !q.includes(' ') && /^(https?:\/\/|[\w-]+(\.[\w-]+)+(\/\S*)?$)/i.test(q);
  location.href = isUrl ? (/^https?:/i.test(q) ? q : 'https://' + q) : ENGINES[state.engine][1] + encodeURIComponent(q);
}

function calc(q) {
  if (!/^[\d+\-*/().% ]+$/.test(q) || !/\d\s*[+\-*/%]\s*[\d(]/.test(q)) return null;
  try { const r = Function(`"use strict";return(${q})`)(); return Number.isFinite(r) ? +r.toFixed(8) : null; } catch { return null; }
}

function commands() {
  const c = [
    { t: 'Open settings', run: openSettings },
    { t: 'Toggle fullscreen', run: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()) },
  ];
  for (const f of SCHEMA) {
    if (f.t === 'toggle' && f.k !== 'demo') c.push({ t: `Toggle ${f.l.toLowerCase()}`, run: () => set({ [f.k]: !state[f.k] }) });
    if (f.t === 'select') f.o.forEach(v => c.push({ t: `${f.l}: ${label(v)}`, run: () => set({ [f.k]: v }) }));
  }
  return c;
}

function results(raw) {
  const q = raw.trim(), lo = q.toLowerCase();
  const cmds = commands().filter(c => !lo || c.t.toLowerCase().includes(lo));
  if (!lo) return cmds.slice(0, 7);
  const sum = calc(q);
  const links = state.links.filter(l => l.n.toLowerCase().startsWith(lo)).map(l => ({ t: `Open ${l.n}`, k: 'Link', run: () => (location.href = l.u) }));
  return [
    ...(sum === null ? [] : [{ t: `= ${sum}`, k: 'Copy', run: () => { navigator.clipboard.writeText(String(sum)); toast('Copied'); } }]),
    ...links,
    ...cmds.slice(0, 5),
    { t: `Search ${label(state.engine)} for “${q}”`, k: 'Web', run: () => search(q) },
  ];
}

/* ---------- palette ---------- */
let items = [], idx = 0;
const mark = i => { idx = i; [...list.children].forEach((c, j) => c.classList.toggle('on', j === i)); };
const run = it => { closePalette(); it.run(); };

function render() {
  items = results(inp.value);
  idx = 0;
  list.replaceChildren(...items.map((it, i) => el('div', {
    className: 'opt' + (i ? '' : ' on'),
    onmousedown: e => { e.preventDefault(); run(it); },
    onmousemove: () => mark(i),
  }, el('span', {}, it.t), el('small', {}, it.k ?? 'Command'))));
}

export function openPalette() { closeSettings(); pal.hidden = false; inp.value = ''; render(); inp.focus(); }
export function closePalette() { pal.hidden = true; }

inp.oninput = render;
inp.onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    mark((idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length);
  } else if (e.key === 'Enter' && items[idx]) run(items[idx]);
};
[pal, sheet].forEach(s => s.addEventListener('mousedown', e => { if (e.target === s) { closePalette(); closeSettings(); } }));
$('hint').onclick = openPalette;
$('sx').onclick = closeSettings;

document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  if (mod && e.key === 'k') { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); }
  else if (mod && e.key === ',') { e.preventDefault(); openSettings(); }
  else if (e.key === 'Escape') { closePalette(); closeSettings(); }
  else if (!typing && !mod && !e.altKey && e.key.length === 1 && pal.hidden && sheet.hidden) openPalette(); // type anywhere to search
});

/* ---------- settings window ---------- */
let tab = SCHEMA[0].g;
export function openSettings() { closePalette(); sheet.hidden = false; draw(tab); }
export function closeSettings() { sheet.hidden = true; }

function control(f) {
  const v = state[f.k], put = x => set({ [f.k]: x });
  if (f.t === 'toggle') return el('input', { type: 'checkbox', className: 'sw', checked: v, onchange: e => put(e.target.checked) });
  if (f.t === 'range') {
    const out = el('output', {}, v + f.u);
    return el('div', { className: 'rng' }, el('input', { type: 'range', min: f.min, max: f.max, value: v, oninput: e => { out.value = e.target.value + f.u; put(+e.target.value); } }), out);
  }
  if (f.t === 'select') return el('select', { onchange: e => put(e.target.value) }, ...f.o.map(o => el('option', { value: o, selected: o === v }, label(o))));
  if (f.t === 'links') {
    return el('textarea', {
      rows: 5, spellcheck: false, value: v.map(l => `${l.n} | ${l.u}`).join('\n'),
      onchange: e => put(e.target.value.split('\n').map(s => s.split('|').map(x => x.trim())).filter(([n, u]) => n && u)
        .map(([n, u]) => ({ n, u: /^https?:/.test(u) ? u : 'https://' + u }))),
    });
  }
  return el('input', {
    type: f.t, value: v, spellcheck: false, autocomplete: 'off',
    onchange: e => {
      put(e.target.value.trim());
      if (f.g === 'Last.fm' && state.user && state.key && state.demo) { set({ demo: false }); draw(tab); }
    },
  });
}

const foot = () => el('div', { className: 'foot' },
  el('button', { onclick: () => { const { user, key, ...rest } = state; navigator.clipboard.writeText(JSON.stringify(rest)); toast('Settings copied (API key left out)'); } }, 'Export'),
  el('button', { onclick: () => { const j = prompt('Paste exported settings'); if (!j) return; try { set(JSON.parse(j)); draw(tab); } catch { toast('That is not valid settings text'); } } }, 'Import'),
  el('button', { onclick: () => { if (confirm('Reset everything except your Last.fm login?')) { reset({ user: state.user, key: state.key }); draw(tab); } } }, 'Reset'),
);

function draw(g) {
  tab = g;
  $('tabs').replaceChildren(...[...new Set(SCHEMA.map(f => f.g))].map(n => el('button', { className: n === g ? 'on' : '', onclick: () => draw(n) }, n)));
  $('pane').replaceChildren(
    ...SCHEMA.filter(f => f.g === g).map(f => el('div', { className: 'row' }, el('span', {}, f.l), control(f))),
    ...(g === 'Page' ? [foot()] : []),
  );
}
