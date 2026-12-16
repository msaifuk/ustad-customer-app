import React, { useMemo, useRef, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { LEAFLET_CSS, LEAFLET_JS } from './leafletSource';
import { t } from './i18n';
import { nativeMapsOn } from './nativeMaps';
import NativeLiveMap from './NativeLiveMap';

// Map tiles. The server can switch provider later (GET /api/map-config) without an app update.
export const DEFAULT_TILES = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
};

// The page inside the WebView: a Leaflet map with the customer's home and the worker.
// The app calls window.ustadUpdate({...}) to move the worker without reloading.
function mapHtml(tiles) {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${LEAFLET_CSS}
html,body,#map{height:100%;margin:0;padding:0;background:#eef0f3}
.pin{font-size:26px;line-height:26px;text-align:center;filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))}
.leaflet-control-attribution{font-size:9px}
</style></head><body><div id="map"></div>
<script>${LEAFLET_JS}</script>
<script>
var map = L.map('map', { zoomControl: false, attributionControl: true }).setView([33.64, 73.06], 13);
L.tileLayer(${JSON.stringify(tiles.url)}, { maxZoom: ${Number(tiles.maxZoom) || 19}, attribution: ${JSON.stringify(tiles.attribution || '')} }).addTo(map);
function icon(e){ return L.divIcon({ className: 'pin', html: e, iconSize: [30, 30], iconAnchor: [15, 26] }); }
var home = null, worker = null, line = null, fitted = false, userMoved = false;
map.on('dragstart zoomstart', function(e){ if (e && e.originalEvent) userMoved = true; });
window.ustadUpdate = function (d) {
  try {
    if (d.home && !home) home = L.marker([d.home.lat, d.home.lng], { icon: icon('🏠') }).addTo(map);
    if (d.worker) {
      var p = [d.worker.lat, d.worker.lng];
      if (!worker) worker = L.marker(p, { icon: icon('🛵'), zIndexOffset: 1000 }).addTo(map);
      else worker.setLatLng(p);
    } else if (worker) { map.removeLayer(worker); worker = null; }
    if (line) { map.removeLayer(line); line = null; }
    if (home && worker) line = L.polyline([home.getLatLng(), worker.getLatLng()], { color: '#6353f7', weight: 3, dashArray: '6 8', opacity: 0.8 }).addTo(map);
    if (!userMoved || !fitted) {
      var pts = [home && home.getLatLng(), worker && worker.getLatLng()].filter(Boolean);
      if (pts.length === 2) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
      else if (pts.length === 1) map.setView(pts[0], 15);
      fitted = true;
    }
    window.__state = { home: !!home, worker: worker ? worker.getLatLng() : null };
  } catch (e) { window.__err = String(e); }
};
true;
</script></body></html>`;
}

// Shows where the worker is while they travel to the customer.
// home: { latitude, longitude } of the booking (may be null), worker: { latitude, longitude, at }.
function Waiting() {
  return (
    <View style={styles.overlay} pointerEvents="none">
      <Text style={styles.overlayText}>{t('Worker ki location ka intezar…')}</Text>
    </View>
  );
}

export default function LiveMap(props) {
  if (nativeMapsOn(props.tiles)) return <NativeLiveMap {...props} overlay={props.worker ? null : <Waiting />} />;
  return <WebLiveMap {...props} />;
}

function WebLiveMap({ home, worker, tiles = DEFAULT_TILES, height = 240, baseUrl }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const html = useMemo(() => mapHtml(tiles), [tiles.url, tiles.attribution, tiles.maxZoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = JSON.stringify({
    home: home && home.latitude != null ? { lat: Number(home.latitude), lng: Number(home.longitude) } : null,
    worker: worker ? { lat: Number(worker.latitude), lng: Number(worker.longitude) } : null,
  });

  useEffect(() => {
    if (ready && ref.current) ref.current.injectJavaScript(`window.ustadUpdate(${payload}); true;`);
  }, [ready, payload]);

  return (
    <View style={[styles.box, { height }]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html, baseUrl }}
        onLoadEnd={() => setReady(true)}
        javaScriptEnabled
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        style={styles.web}
      />
      {!worker ? (
        <View style={styles.overlay} pointerEvents="none">
          <Text style={styles.overlayText}>{t('Worker ki location ka intezar…')}</Text>
        </View>
      ) : null}
    </View>
  );
}

// "abhi", "1 min pehle", "5 min pehle"
export function agoLabel(at, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(at).getTime()) / 1000));
  if (s < 60) return t('abhi');
  return t('{n} min pehle', { n: Math.round(s / 60) });
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f3', marginTop: 10 },
  web: { flex: 1, backgroundColor: 'transparent' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center' },
  overlayText: { backgroundColor: 'rgba(26,26,46,0.8)', color: '#fff', fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
});
