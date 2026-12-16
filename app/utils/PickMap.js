import React, { useMemo, useRef, useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { LEAFLET_CSS, LEAFLET_JS } from './leafletSource';
import { DEFAULT_TILES } from './LiveMap';
import { nativeMapsOn } from './nativeMaps';
import NativePickMap from './NativePickMap';

// Booking map, like ride apps: the pin stays in the middle, the customer moves the map
// under it. Nearby free workers are shown as small markers.
// center: { latitude, longitude, seq } - change seq to move the map there (GPS / city button).
// onMove({ latitude, longitude }, byUser) - called when the map stops moving; byUser = the customer dragged it.
function html(tiles) {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>${LEAFLET_CSS}
html,body,#map{height:100%;margin:0;padding:0;background:#eef0f3}
#pin{position:absolute;left:50%;top:50%;z-index:1000;transform:translate(-50%,-100%);font-size:34px;line-height:34px;pointer-events:none;
  filter:drop-shadow(0 2px 2px rgba(0,0,0,.35));transition:transform .15s}
#pin.up{transform:translate(-50%,-125%)}
#dot{position:absolute;left:50%;top:50%;z-index:999;width:8px;height:4px;margin:-2px 0 0 -4px;border-radius:50%;background:rgba(0,0,0,.35);pointer-events:none}
.w{width:22px;height:22px;border-radius:11px;background:#fff;border:2px solid #6353f7;display:flex;align-items:center;justify-content:center;font-size:12px;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.leaflet-control-attribution{font-size:9px}
</style></head><body><div id="map"></div><div id="dot"></div><div id="pin">📍</div>
<script>${LEAFLET_JS}</script>
<script>
function send(o){ var s=JSON.stringify(o); if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s); else if (window.parent !== window) window.parent.postMessage(s,'*'); }
var map = L.map('map', { zoomControl: false }).setView([33.64, 73.06], 15);
L.tileLayer(${JSON.stringify(tiles.url)}, { maxZoom: ${Number(tiles.maxZoom) || 19}, attribution: ${JSON.stringify(tiles.attribution || '')} }).addTo(map);
var layer = L.layerGroup().addTo(map), pin = document.getElementById('pin');
var byUser = false;
map.on('dragstart zoomstart', function(e){ if (e && (e.type === 'dragstart' || e.originalEvent)) byUser = true; });
map.on('movestart', function(){ pin.className='up'; send({ type:'moving' }); });
map.on('moveend', function(){ pin.className=''; var c=map.getCenter(); send({ type:'center', lat:c.lat, lng:c.lng, user: byUser }); byUser = false; });
window.ustadCenter = function (lat, lng, zoom) { byUser = false; map.setView([lat, lng], zoom || map.getZoom() || 15); };
window.ustadWorkers = function (list) {
  layer.clearLayers();
  (list || []).forEach(function (w) {
    L.marker([w.latitude, w.longitude], { icon: L.divIcon({ className: '', html: '<div class="w">🛠️</div>', iconSize: [22,22], iconAnchor: [11,11] }), interactive: false }).addTo(layer);
  });
  window.__workers = (list || []).length;
};
send({ type:'ready' });
true;
</script></body></html>`;
}

export default function PickMap(props) {
  if (nativeMapsOn(props.tiles)) return <NativePickMap {...props} />;
  return <WebPickMap {...props} />;
}

function WebPickMap({ center, workers, onMove, tiles = DEFAULT_TILES, baseUrl, height = 260 }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const page = useMemo(() => html(tiles), [tiles.url, tiles.attribution, tiles.maxZoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (js) => { if (ref.current) ref.current.injectJavaScript(`${js}; true;`); };

  useEffect(() => {
    if (ready && center) run(`window.ustadCenter(${Number(center.latitude)}, ${Number(center.longitude)}, ${center.zoom || 15})`);
  }, [ready, center && center.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (ready) run(`window.ustadWorkers(${JSON.stringify((workers || []).map((w) => ({ latitude: w.latitude, longitude: w.longitude })))})`);
  }, [ready, JSON.stringify(workers || [])]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMessage = (e) => {
    let m = null;
    try { m = JSON.parse(e.nativeEvent.data); } catch (_) { return; }
    if (m.type === 'ready') setReady(true);
    if (m.type === 'center' && Number.isFinite(m.lat) && Number.isFinite(m.lng)) onMove({ latitude: m.lat, longitude: m.lng }, !!m.user);
  };

  return (
    <View style={[styles.box, { height }]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: page, baseUrl }}
        onMessage={onMessage}
        javaScriptEnabled
        setSupportMultipleWindows={false}
        nestedScrollEnabled
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f3', marginBottom: 10 },
  web: { flex: 1, backgroundColor: 'transparent' },
});
