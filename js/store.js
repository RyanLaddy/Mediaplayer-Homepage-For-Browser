/* Settings: one object, saved to localStorage, observable. */
const KEY = 'mediaplayer-home:v2';

export const THEMES = {
  art:      null, // blurred album art + colours picked from the cover
  midnight: { bg: '#0b0d14', accent: '#7aa2ff' },
  sunset:   { bg: '#2a1038', accent: '#ffb36b' },
  forest:   { bg: '#0c1a14', accent: '#9be3b5' },
  mono:     { bg: '#111111', accent: '#ffffff' },
};

export const ENGINES = {
  duck:    ['DuckDuckGo', 'https://duckduckgo.com/?q='],
  google:  ['Google', 'https://www.google.com/search?q='],
  brave:   ['Brave', 'https://search.brave.com/search?q='],
  bing:    ['Bing', 'https://www.bing.com/search?q='],
  youtube: ['YouTube', 'https://www.youtube.com/results?search_query='],
  wiki:    ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='],
};

export const DEFAULTS = {
  user: '', key: '', demo: true, seen: false,
  theme: 'art', adaptive: true, blur: 60, dim: 45,
  spin: true, spinSecs: 10, tilt: 14, viz: 'bars', zen: false,
  name: '', showClock: true, clock24: true, showRecent: true, showLinks: true, engine: 'duck',
  links: [
    { n: 'YouTube', u: 'https://youtube.com' }, { n: 'Gmail', u: 'https://mail.google.com' },
    { n: 'GitHub', u: 'https://github.com' }, { n: 'Reddit', u: 'https://reddit.com' },
    { n: 'Spotify', u: 'https://open.spotify.com' },
  ],
};

/* The settings window and the command palette are both generated from this list.
   Add a row here and it shows up in both. t = toggle | range | select | text | password | links */
export const SCHEMA = [
  { g: 'Last.fm', k: 'user',     l: 'Username',  t: 'text' },
  { g: 'Last.fm', k: 'key',      l: 'API key',   t: 'password' },
  { g: 'Last.fm', k: 'demo',     l: 'Demo mode', t: 'toggle' },
  { g: 'Look',    k: 'theme',    l: 'Theme',     t: 'select', o: Object.keys(THEMES) },
  { g: 'Look',    k: 'adaptive', l: 'Accent from album art', t: 'toggle' },
  { g: 'Look',    k: 'blur',     l: 'Background blur', t: 'range', min: 0, max: 120, u: 'px' },
  { g: 'Look',    k: 'dim',      l: 'Background dimming', t: 'range', min: 0, max: 90, u: '%' },
  { g: 'Motion',  k: 'spin',     l: 'Spin vinyl', t: 'toggle' },
  { g: 'Motion',  k: 'spinSecs', l: 'Seconds per turn', t: 'range', min: 2, max: 20, u: 's' },
  { g: 'Motion',  k: 'tilt',     l: '3D tilt', t: 'range', min: 0, max: 30, u: '°' },
  { g: 'Motion',  k: 'viz',      l: 'Visualizer', t: 'select', o: ['off', 'bars', 'wave'] },
  { g: 'Page',    k: 'name',     l: 'Your name', t: 'text' },
  { g: 'Page',    k: 'zen',      l: 'Zen mode', t: 'toggle' },
  { g: 'Page',    k: 'showClock',  l: 'Clock', t: 'toggle' },
  { g: 'Page',    k: 'clock24',    l: '24-hour time', t: 'toggle' },
  { g: 'Page',    k: 'showRecent', l: 'Recently played', t: 'toggle' },
  { g: 'Page',    k: 'showLinks',  l: 'Quick links', t: 'toggle' },
  { g: 'Page',    k: 'engine',   l: 'Search engine', t: 'select', o: Object.keys(ENGINES) },
  { g: 'Page',    k: 'links',    l: 'Quick links (Name | url)', t: 'links' },
];

function load() {
  try {
    const cur = JSON.parse(localStorage.getItem(KEY));
    if (cur) return cur;
    const old = JSON.parse(localStorage.getItem('webhome-settings')); // v1 → keep login, name, links
    if (old) {
      const { user, key, name, links, engine } = old;
      const keep = Object.entries({ user, key, name, links, engine }).filter(([, v]) => v);
      return { ...Object.fromEntries(keep), demo: !(user && key) };
    }
  } catch {}
  return {};
}

export const state = { ...DEFAULTS, ...load() };
if (!ENGINES[state.engine]) state.engine = 'duck';

const subs = new Set();
export const on = fn => subs.add(fn);

export function set(patch) {
  Object.assign(state, patch);
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  subs.forEach(fn => fn(state, patch));
}

export const reset = keep => set({ ...DEFAULTS, ...keep, demo: !(keep.user && keep.key), seen: true });
