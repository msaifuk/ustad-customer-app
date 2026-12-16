import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { mapsModule } from './nativeMaps';

// Live worker map on the phone's own map: the customer's home, the worker on the way,
// and a dashed line between them. Keeps both in view until the customer moves the map.
export default function NativeLiveMap({ home, worker, height = 240, overlay }) {
  const { default: MapView, Marker, Polyline, PROVIDER_GOOGLE } = mapsModule();
  const ref = useRef(null);
  const userMoved = useRef(false);
  const h = home && home.latitude != null ? { latitude: Number(home.latitude), longitude: Number(home.longitude) } : null;
  const w = worker ? { latitude: Number(worker.latitude), longitude: Number(worker.longitude) } : null;
  const start = h || w || { latitude: 33.64, longitude: 73.06 };

  useEffect(() => {
    if (!ref.current || userMoved.current) return;
    const pts = [h, w].filter(Boolean);
    if (pts.length === 2) {
      ref.current.fitToCoordinates(pts, { edgePadding: { top: 50, right: 50, bottom: 50, left: 50 }, animated: true });
    } else if (pts.length === 1) {
      ref.current.animateToRegion({ ...pts[0], latitudeDelta: 0.01, longitudeDelta: 0.01 }, 400);
    }
  }, [h && h.latitude, h && h.longitude, w && w.latitude, w && w.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[styles.box, { height }]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={{ ...start, latitudeDelta: 0.03, longitudeDelta: 0.03 }}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        onRegionChangeComplete={(r, d) => { if (d && d.isGesture) userMoved.current = true; }}
      >
        {h ? (
          <Marker coordinate={h} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.9 }}>
            <Text style={styles.pin}>🏠</Text>
          </Marker>
        ) : null}
        {w ? (
          <Marker coordinate={w} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.9 }} zIndex={10}>
            <Text style={styles.pin}>🛵</Text>
          </Marker>
        ) : null}
        {h && w ? <Polyline coordinates={[h, w]} strokeColor="#6353f7" strokeWidth={3} lineDashPattern={[6, 8]} /> : null}
      </MapView>
      {overlay}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f3', marginTop: 10 },
  pin: { fontSize: 26, lineHeight: 30 },
});
