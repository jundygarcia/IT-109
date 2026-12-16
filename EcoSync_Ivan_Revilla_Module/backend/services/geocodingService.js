/*
 * Geocoding adapter (Ivan - maps integration)
 *
 * GEOCODER in .env:
 *   nominatim (default) - OpenStreetMap Nominatim public API (needs internet).
 *                         Usage policy: max 1 request per second, a real
 *                         User-Agent, results cached. https://operations.osmfoundation.org/policies/nominatim/
 *   mock                - offline test adapter returning fixed results
 *   disabled            - geocoding turned off (manual map pin still works)
 */
const BASE = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const USER_AGENT = process.env.GEOCODER_USER_AGENT || 'EcoSync-IT109-StudentProject/2.0';
const cache = new Map();
let lastCall = 0;

function provider() {
  return (process.env.GEOCODER || 'nominatim').toLowerCase();
}

async function throttle() {
  const wait = lastCall + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
}

async function callNominatim(pathAndQuery) {
  if (cache.has(pathAndQuery)) return cache.get(pathAndQuery);
  await throttle();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(BASE + pathAndQuery, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' },
      signal: controller.signal
    });
    if (!res.ok) throw new Error('Geocoding service returned ' + res.status);
    const data = await res.json();
    if (cache.size > 500) cache.clear();
    cache.set(pathAndQuery, data);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function search(query) {
  const p = provider();
  if (p === 'disabled') throw Object.assign(new Error('Geocoding is disabled'), { status: 503 });
  if (p === 'mock') {
    return [{ display_name: `${query} (mock result)`, lat: 14.5995, lng: 120.9842 }];
  }
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '5' });
  if (process.env.GEOCODER_COUNTRY) params.set('countrycodes', process.env.GEOCODER_COUNTRY);
  const data = await callNominatim('/search?' + params.toString());
  return (data || []).map((d) => ({
    display_name: d.display_name,
    lat: Number(d.lat),
    lng: Number(d.lon)
  }));
}

async function reverse(lat, lng) {
  const p = provider();
  if (p === 'disabled') throw Object.assign(new Error('Geocoding is disabled'), { status: 503 });
  if (p === 'mock') {
    return { display_name: `Mock address near ${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng };
  }
  const params = new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', zoom: '18' });
  const d = await callNominatim('/reverse?' + params.toString());
  if (!d || d.error) return { display_name: null, lat, lng };
  return { display_name: d.display_name, lat, lng };
}

module.exports = { search, reverse, provider };
