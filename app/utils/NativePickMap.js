import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import { mapsModule } from './nativeMaps';

// The booking map on the phone's own map (Google Maps on Android, Apple Maps on iPhone).
// Same behaviour as the web map: the pin stays in the middle and the customer moves the
// map under it; nearby free workers show as small markers.
const DELTA = 0.008; // about street level (zoom 15)

export default function NativePickMap({ center, workers, onMove, height = 260 }) {
  const { default: MapView, Marker, PROVIDER_GOOGLE } = mapsModule();
  const ref = useRef(null);
  const [lifted, setLifted] = useState(false);
  const start = useRef({
    latitude: center ? Number(center.latitude) : 33.64,
    longitude: center ? Number(center.longitude) : 73.06,
    latitudeDelta: DELTA,
    longitudeDelta: DELTA,
  }).current;

  useEffect(() => {
    if (ref.current && center) {
      ref.current.animateToRegion({
        latitude: Number(center.latitude), longitude: Number(center.longitude),
        latitudeDelta: DELTA, longitudeDelta: DELTA,
      }, 400);
    }
  }, [center && center.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[styles.box, { height }]}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={start}
        toolbarEnabled={false}
        showsPointsOfInterest
        rotateEnabled={false}
        pitchEnabled={false}
        onRegionChange={() => { if (!lifted) setLifted(true); }}
        onRegionChangeComplete={(r, details) => {
          setLifted(false);
          onMove({ latitude: r.latitude, longitude: r.longitude }, !!(details && details.isGesture));
        }}
      >
        {(workers || []).map((w, i) => (
          <Marker
            key={`${i}-${w.latitude}-${w.longitude}`}
            coordinate={{ latitude: Number(w.latitude), longitude: Number(w.longitude) }}
            tracksViewChanges={false}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.worker}><Text style={styles.workerIcon}>🛠️</Text></View>
          </Marker>
        ))}
      </MapView>
      <View pointerEvents="none" style={styles.dot} />
      <Text pointerEvents="none" style={[styles.pin, lifted && styles.pinUp]}>📍</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f3', marginBottom: 10 },
  pin: {
    position: 'absolute', left: '50%', top: '50%', width: 40, marginLeft: -20, marginTop: -36,
    fontSize: 32, lineHeight: 36, textAlign: 'center',
  },
  pinUp: { marginTop: -46 },
  dot: {
    position: 'absolute', left: '50%', top: '50%', width: 8, height: 4, marginLeft: -4, marginTop: -2,
    borderRadius: 4, backgroundColor: 'rgba(0,0,0,0.35)',
  },
  worker: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 2, borderColor: '#6353f7',
    alignItems: 'center', justifyContent: 'center',
  },
  workerIcon: { fontSize: 12 },
});
