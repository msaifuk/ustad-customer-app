import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

// The phone's own map (Google Maps on Android, Apple Maps on iPhone) is used only in
// app builds from 1.2.0 on: older builds don't have it, and an app update must not
// switch them to it. Android also needs the Google key to have been built in, and the
// server switch (MAP_PROVIDER=google in Railway -> /api/map-config "google": true),
// which is turned on once Google billing works.
const FIRST = [1, 2, 0];

function atLeast(v, min) {
  const p = String(v || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < min.length; i++) {
    if ((p[i] || 0) !== min[i]) return (p[i] || 0) > min[i];
  }
  return true;
}

export function nativeMapsOn(tiles) {
  if (Platform.OS === 'web') return false;
  if (!tiles || tiles.google !== true) return false;
  if (!atLeast(Updates.runtimeVersion, FIRST)) return false;
  if (Platform.OS === 'android') {
    const extra = (Constants.expoConfig && Constants.expoConfig.extra) || {};
    return !!extra.googleMaps;
  }
  return true;
}

// Loaded only when used, so builds without the native map module never touch it.
export function mapsModule() {
  return require('react-native-maps');
}

export const _test = { atLeast };
