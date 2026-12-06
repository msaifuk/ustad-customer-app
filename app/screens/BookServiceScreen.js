import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import * as Location from 'expo-location';
import api from '../utils/api';
import { availableDays, slotLabel, timeLabel } from '../utils/slots';

export default function BookServiceScreen({ navigation, route }) {
  const { service } = route.params;
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState(null); // { latitude, longitude } from GPS, or null
  const [locating, setLocating] = useState(false);
  // When: null = as soon as possible, otherwise a Date picked from the slots below.
  const [later, setLater] = useState(false);
  const [days, setDays] = useState(() => availableDays());
  const [dayKey, setDayKey] = useState(null);
  const [slot, setSlot] = useState(null);
  const [outside, setOutside] = useState(null); // message when the location is outside the service area

  // Is this location somewhere we work? Never blocks booking if the check itself fails.
  const checkArea = async (c) => {
    try {
      const res = await api.get(`/service-area?latitude=${c.latitude}&longitude=${c.longitude}`);
      setOutside(res.data.inside === false ? res.data.message : null);
    } catch (_) {
      setOutside(null);
    }
  };

  // If the customer already allowed location before, fill it in straight away.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === 'granted' && alive) useMyLocation(true);
      } catch (_) { /* optional */ }
    })();
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseLater = () => {
    const fresh = availableDays(); // recompute so old slots disappear
    setDays(fresh);
    setLater(true);
    if (!dayKey && fresh.length) setDayKey(fresh[0].key);
  };
  const currentDay = days.find((d) => d.key === dayKey) || days[0];

  // Optional: share the exact location so the worker can navigate straight to it.
  const useMyLocation = async (quiet = false) => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!quiet) Alert.alert('Location off', 'Location ki ijazat nahi mili. Aap address likh kar bhi booking kar sakte hain, lekin location se qareeb ka worker jaldi milta hai.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setCoords(c);
      checkArea(c);
      // Fill the address box only if it is still empty; the customer can edit it.
      try {
        const [place] = await Location.reverseGeocodeAsync(c);
        const guess = place
          ? [place.name, place.street, place.district, place.city].filter(Boolean)
              .filter((v, i, a) => a.indexOf(v) === i).join(', ')
          : '';
        if (guess) setAddress((current) => (current.trim() ? current : guess));
      } catch (_) { /* address lookup is optional */ }
    } catch (error) {
      if (!quiet) Alert.alert('Error', 'Location nahi mil saki. GPS on karein ya address likh dein.');
    } finally {
      setLocating(false);
    }
  };

  const handleBooking = async () => {
    if (address.trim().length < 5) {
      Alert.alert('Error', 'Please enter your full address');
      return;
    }

    if (later && !slot) {
      Alert.alert('Time chunein', 'Din aur waqt chunein, ya "Abhi" chunein.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/bookings', {
        scheduled_for: later && slot ? slot.toISOString() : undefined,
        service_id: service.id,
        address: address.trim(),
        latitude: coords ? coords.latitude : null,
        longitude: coords ? coords.longitude : null,
        notes,
      });

      const { worker } = response.data;

      setLoading(false);

      if (!worker) {
        // Booked for later: a worker is assigned about an hour before.
        Alert.alert(
          '📅 Booking ho gayi!',
          `${slotLabel(slot)} ke liye booking ho gayi.\nTaqreeban 1 ghanta pehle worker assign hoga aur aapko notification milegi.`,
          [{ text: 'OK', onPress: () => navigation.navigate('MyBookings') }]
        );
        return;
      }

      Alert.alert(
        '🎉 Booking Confirmed!',
        `Worker: ${worker.name}\nTrade: ${worker.trade}\nLevel: ${worker.level}\nRating: ⭐ ${worker.rating || 'New'}\n\nWo jald hi aapke paas pohunchenge!`,
        [
          {
            text: 'OK',
            onPress: () => navigation.navigate('MyBookings')
          }
        ]
      );
    } catch (error) {
      setLoading(false);
      const data = error.response?.data;

      if (data?.code === 'NO_WORKER_AVAILABLE') {
        // Nothing was booked - the server found no free worker for this trade.
        Alert.alert(
          'No worker available right now',
          later
            ? data.message
            : `${data.message}\n\nAbhi koi ${service.category} free nahi hai. "Baad mein" chun kar kisi aur waqt ki booking kar sakte hain.`,
          later
            ? [{ text: 'OK' }]
            : [{ text: 'Baad mein book karein', onPress: chooseLater }, { text: 'OK' }]
        );
      } else if (data?.code === 'OUTSIDE_SERVICE_AREA') {
        setOutside(data.message);
        Alert.alert('Service area se bahar', data.message);
      } else if (error.response?.status === 401) {
        Alert.alert('Session expired', 'Please log out and log in again.');
      } else {
        Alert.alert('Error', data?.message || 'Booking failed. Check your internet and try again.');
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.inner}>

        {/* Header */}
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>

        {/* Service Details */}
        <View style={styles.serviceCard}>
          <Text style={styles.serviceCategory}>{service.category}</Text>
          <Text style={styles.serviceName}>{service.name}</Text>
          <Text style={styles.serviceDesc}>{service.description}</Text>
          <View style={styles.serviceFooter}>
            <Text style={styles.servicePrice}>PKR {service.fixed_price}</Text>
            <Text style={styles.serviceDuration}>⏱ {service.duration_minutes} min</Text>
          </View>
        </View>

        {/* Booking Form */}
        <View style={styles.form}>
          <Text style={styles.formTitle}>Booking Details</Text>

          <Text style={styles.label}>Your Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Ghar ka pura address likhein..."
            value={address}
            onChangeText={setAddress}
            multiline
            numberOfLines={3}
            placeholderTextColor="#999"
          />

          <TouchableOpacity
            style={[styles.locationBtn, coords && styles.locationBtnDone]}
            onPress={() => useMyLocation(false)}
            disabled={locating}
          >
            {locating ? (
              <ActivityIndicator color="#6353f7" />
            ) : (
              <Text style={[styles.locationBtnText, coords && styles.locationBtnTextDone]}>
                {coords ? '✅ Location shared — qareeb ka worker milega' : '📍 Meri current location use karein'}
              </Text>
            )}
          </TouchableOpacity>
          {!coords && !locating ? (
            <Text style={styles.locationHint}>Location dene se aapke sab se qareeb wala worker aata hai.</Text>
          ) : null}
          {outside ? (
            <View style={styles.outsideBox}>
              <Text style={styles.outsideText}>📍 {outside}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Kab chahiye?</Text>
          <View style={styles.whenRow}>
            <TouchableOpacity
              style={[styles.whenBtn, !later && styles.whenBtnOn]}
              onPress={() => { setLater(false); setSlot(null); }}
            >
              <Text style={[styles.whenText, !later && styles.whenTextOn]}>⚡ Abhi</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.whenBtn, later && styles.whenBtnOn]}
              onPress={chooseLater}
            >
              <Text style={[styles.whenText, later && styles.whenTextOn]}>📅 Baad mein</Text>
            </TouchableOpacity>
          </View>

          {later && currentDay && (
            <View style={styles.pickerBox}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
                {days.map((d) => (
                  <TouchableOpacity
                    key={d.key}
                    style={[styles.chip, d.key === currentDay.key && styles.chipOn]}
                    onPress={() => { setDayKey(d.key); setSlot(null); }}
                  >
                    <Text style={[styles.chipText, d.key === currentDay.key && styles.chipTextOn]}>{d.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <View style={styles.slotGrid}>
                {currentDay.slots.map((t) => {
                  const on = slot && slot.getTime() === t.getTime();
                  return (
                    <TouchableOpacity key={t.getTime()} style={[styles.slot, on && styles.chipOn]} onPress={() => setSlot(t)}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{timeLabel(t)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {slot && <Text style={styles.slotChosen}>✅ {slotLabel(slot)}</Text>}
            </View>
          )}

          <Text style={styles.label}>Additional Notes (Optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="Koi khas baat batana chahte hain? Likhein..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            placeholderTextColor="#999"
          />

          {/* Price Summary */}
          <View style={styles.priceSummary}>
            <Text style={styles.priceSummaryTitle}>Price Summary</Text>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Service Fee</Text>
              <Text style={styles.priceValue}>PKR {service.fixed_price}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Platform Fee</Text>
              <Text style={styles.priceValue}>PKR 0</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.priceRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>PKR {service.fixed_price}</Text>
            </View>
            <Text style={styles.cashNote}>💵 Cash payment on completion</Text>
          </View>

          <TouchableOpacity
            style={[styles.bookBtn, outside && styles.bookBtnDisabled]}
            onPress={handleBooking}
            disabled={loading || !!outside}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.bookBtnText}>Confirm Booking</Text>
            )}
          </TouchableOpacity>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  locationHint: { fontSize: 12, color: '#888', marginTop: -4, marginBottom: 8 },
  outsideBox: { backgroundColor: '#fef2f2', borderColor: '#fca5a5', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  outsideText: { color: '#b91c1c', fontSize: 14, lineHeight: 20 },
  bookBtnDisabled: { opacity: 0.4 },
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  inner: {
    padding: 16,
    paddingTop: 50,
  },
  backBtn: {
    marginBottom: 16,
  },
  whenRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  whenBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  whenBtnOn: {
    borderColor: '#6353f7',
    backgroundColor: '#6353f7',
  },
  whenText: {
    color: '#555',
    fontWeight: '600',
    fontSize: 14,
  },
  whenTextOn: {
    color: '#fff',
  },
  pickerBox: {
    marginBottom: 16,
  },
  chipRow: {
    marginBottom: 10,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 14,
    marginRight: 8,
    backgroundColor: '#fff',
  },
  chipOn: {
    borderColor: '#6353f7',
    backgroundColor: '#6353f7',
  },
  chipText: {
    color: '#444',
    fontSize: 13,
  },
  chipTextOn: {
    color: '#fff',
    fontWeight: '600',
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slot: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingVertical: 8,
    width: '30%',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  slotChosen: {
    marginTop: 10,
    color: '#10b981',
    fontWeight: '600',
  },
  locationBtn: {
    borderWidth: 1,
    borderColor: '#6353f7',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: -4,
    marginBottom: 16,
  },
  locationBtnDone: {
    borderColor: '#10b981',
    backgroundColor: '#10b98110',
  },
  locationBtnText: {
    textAlign: 'center',
    paddingHorizontal: 12,
    color: '#6353f7',
    fontWeight: '600',
    fontSize: 14,
  },
  locationBtnTextDone: {
    color: '#10b981',
  },
  backText: {
    color: '#6353f7',
    fontSize: 16,
    fontWeight: '500',
  },
  serviceCard: {
    backgroundColor: '#6353f7',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  serviceCategory: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  serviceName: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  serviceDesc: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    marginBottom: 16,
  },
  serviceFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  servicePrice: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  serviceDuration: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#444',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 14,
    fontSize: 14,
    marginBottom: 16,
    color: '#333',
    borderWidth: 1,
    borderColor: '#eee',
    textAlignVertical: 'top',
  },
  priceSummary: {
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 16,
    marginBottom: 20,
  },
  priceSummaryTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#444',
    marginBottom: 12,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  priceLabel: {
    color: '#666',
    fontSize: 14,
  },
  priceValue: {
    color: '#333',
    fontSize: 14,
  },
  divider: {
    height: 1,
    backgroundColor: '#ddd',
    marginVertical: 8,
  },
  totalLabel: {
    fontWeight: 'bold',
    color: '#1a1a2e',
    fontSize: 15,
  },
  totalValue: {
    fontWeight: 'bold',
    color: '#6353f7',
    fontSize: 15,
  },
  cashNote: {
    color: '#888',
    fontSize: 12,
    marginTop: 8,
    textAlign: 'center',
  },
  bookBtn: {
    backgroundColor: '#6353f7',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
  },
  bookBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});