/* Thin Last.fm client. */
const API = 'https://ws.audioscrobbler.com/2.0/';
const PLACEHOLDER = '2a96cbd8b46e442fc41c2b86b821562f';

const call = async params => {
  const res = await fetch(API + '?' + new URLSearchParams({ format: 'json', ...params }), { cache: 'no-store' });
  const data = await res.json();
  if (data.error) throw new Error(data.message);
  return data;
};

const cover = imgs => {
  for (let i = imgs.length - 1; i >= 0; i--) {
    const src = imgs[i]['#text'];
    if (src && !src.includes(PLACEHOLDER)) return src;
  }
  return '';
};

const track = x => ({
  name: x.name,
  artist: x.artist['#text'] || x.artist.name,
  album: x.album?.['#text'] ?? '',
  art: cover(x.image ?? []),
  playing: x['@attr']?.nowplaying === 'true',
  at: x.date ? +x.date.uts : 0,
});

export async function nowPlaying({ user, key }) {
  const d = await call({ method: 'user.getrecenttracks', user, api_key: key, limit: 6 });
  const list = [].concat(d.recenttracks.track ?? []).map(track);
  return { now: list[0] ?? null, recent: list.slice(1, 6) };
}

export async function todayCount({ user, key }) {
  const from = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000);
  const d = await call({ method: 'user.getrecenttracks', user, api_key: key, limit: 1, from });
  return +d.recenttracks['@attr'].total;
}

export const demo = () => ({
  now: {
    name: "Can't Get Enough", artist: 'J. Cole', album: 'Cole World: The Sideline Story', playing: true, at: 0,
    art: 'https://lastfm-img.freetls.fastly.net/i/u/300x300/0e16b68c3a464068adf15d6d4ce5be9d.png',
  },
  recent: ['Note to Self', '3001', 'School Daze', 'Only You'].map(name => ({ name, artist: 'J. Cole' })),
});
