const { haversineKm } = require('../utils/haversine');

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
const OSRM_URL = 'https://router.project-osrm.org/route/v1/driving';
const USER_AGENT = 'RoadLedger/1.0 (fleet-management-app)';

const searchCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function sampleCoordinates(rawCoords, maxPoints = 25) {
  if (!Array.isArray(rawCoords) || rawCoords.length === 0) return [];
  if (rawCoords.length <= maxPoints) {
    return rawCoords.map(([lng, lat]) => ({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    }));
  }

  const sampled = [];
  const step = (rawCoords.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    const idx = Math.min(rawCoords.length - 1, Math.round(i * step));
    const [lng, lat] = rawCoords[idx];
    sampled.push({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    });
  }
  return sampled;
}

async function queryNominatim(q, restrictIndia) {
  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '5',
  });
  if (restrictIndia) {
    params.set('countrycodes', 'in');
  }

  const res = await fetch(`${NOMINATIM_URL}?${params.toString()}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`Nominatim HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Searches real place names using OpenStreetMap Nominatim (no API key required).
 */
async function searchPlaces(req, res) {
  try {
    const q = String(req.query?.q || '').trim();
    if (q.length < 2) {
      return res.json({ places: [] });
    }

    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ places: cached.places });
    }

    let raw = await queryNominatim(q, true);
    if (!Array.isArray(raw) || raw.length === 0) {
      raw = await queryNominatim(q, false);
    }

    const places = (raw || [])
      .map((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

        const parts = String(item.display_name || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const shortLabel = parts.slice(0, 3).join(', ') || item.display_name;

        return {
          label: item.display_name,
          shortLabel,
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        };
      })
      .filter(Boolean);

    searchCache.set(cacheKey, {
      places,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return res.json({ places });
  } catch (err) {
    console.warn('[geo] searchPlaces error:', err.message);
    return res.status(502).json({
      error: 'Place lookup temporarily unavailable',
      places: [],
    });
  }
}

/**
 * Computes real driving road distance and ETA via OSRM, falling back to
 * straight-line Haversine distance if OSRM is unreachable.
 */
async function computeRoadRoute(fromLat, fromLng, toLat, toLng) {
  const straightKm = Number(
    haversineKm(fromLat, fromLng, toLat, toLng).toFixed(2)
  );

  try {
    const url = `${OSRM_URL}/${fromLng},${fromLat};${toLng},${toLat}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(6000),
    });

    if (res.ok) {
      const json = await res.json();
      const route = json?.routes?.[0];
      if (route && Number.isFinite(route.distance)) {
        const distanceKm = Number((route.distance / 1000).toFixed(2));
        const durationMinutes = Math.max(
          1,
          Math.round((Number(route.duration) || 0) / 60)
        );
        const path = sampleCoordinates(route.geometry?.coordinates || []);
        return {
          distanceKm,
          durationMinutes,
          straightKm,
          source: 'osrm',
          path,
        };
      }
    }
  } catch (err) {
    console.warn('[geo] OSRM fallback to haversine:', err.message);
  }

  return {
    distanceKm: straightKm,
    durationMinutes: Math.max(1, Math.round((straightKm / 45) * 60)),
    straightKm,
    source: 'haversine',
    path: [
      { lat: fromLat, lng: fromLng },
      { lat: toLat, lng: toLng },
    ],
  };
}

/**
 * Endpoint returning real driving distance, ETA, and sampled road path.
 */
async function getRoadRoute(req, res) {
  const fromLat = Number(req.query?.fromLat);
  const fromLng = Number(req.query?.fromLng);
  const toLat = Number(req.query?.toLat);
  const toLng = Number(req.query?.toLng);

  if (
    !Number.isFinite(fromLat) ||
    !Number.isFinite(fromLng) ||
    !Number.isFinite(toLat) ||
    !Number.isFinite(toLng)
  ) {
    return res.status(400).json({
      error: 'Valid fromLat, fromLng, toLat, and toLng are required',
    });
  }

  const route = await computeRoadRoute(fromLat, fromLng, toLat, toLng);
  return res.json(route);
}

/**
 * Resolves a free-text address to `{ lat, lng }` using Nominatim, returning null if not found.
 */
async function geocodeBestMatch(address) {
  const q = String(address || '').trim();
  if (q.length < 2) return null;
  try {
    let raw = await queryNominatim(q, true);
    if (!Array.isArray(raw) || raw.length === 0) {
      raw = await queryNominatim(q, false);
    }
    const first = Array.isArray(raw) ? raw[0] : null;
    if (!first) return null;
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    };
  } catch {
    return null;
  }
}

module.exports = {
  searchPlaces,
  getRoadRoute,
  computeRoadRoute,
  geocodeBestMatch,
};
