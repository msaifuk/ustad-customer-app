import api from './api';
import { DEFAULT_TILES } from './LiveMap';

// Map tile settings from the server (GET /api/map-config), fetched once per app run,
// so the map provider (e.g. MapTiler) can be switched in Railway without an app update.
let cache = null;
export async function mapTiles() {
  if (cache) return cache;
  try {
    const res = await api.get('/map-config');
    if (res.data && typeof res.data.url === 'string') cache = res.data;
  } catch (_) { /* keep the default */ }
  return cache || DEFAULT_TILES;
}
