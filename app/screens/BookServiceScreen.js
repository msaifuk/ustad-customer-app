import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator,
  KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import * as Location from 'expo-location';
import api from '../utils/api';
import { availableDays, slotLabel, timeLabel } from '../utils/slots';
import { money } from '../utils/money';
import { mapTiles } from '../utils/mapTiles';
import { t } from '../utils/i18n';
import PromoBox from '../utils/PromoBox';
import PickMap from '../utils/PickMap';
import { BASE_URL } from '../utils/api';
import { CITIES } from '../utils/cities';
import { CATEGORY_ORDER, categoryMeta } from '../utils/categories';

export default function BookServiceScreen({ navigation, route }) {
  // Custom job ("my job is not in the list"): route.params.custom = { category? }.
  const customParam = route.params?.custom;
  const isCustom = !!customParam;
  const [trade, setTrade] = useState(customParam?.category || null);
  const [description, setDescription] = useState('');
  const [budget, setBudget] = useState('');
  const service = route.params?.service || {
    id: null, name: t('Apna kaam batayein'), category: trade || '', description: '', fixed_price: 0, duration_minutes: 0,
  };
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState(null); // { latitude, longitude } from GPS, or null
  const [locating, setLocating] = useState(false);
  const [tiles, setTiles] = useState(null); // map provider from the server
  useEffect(() => { let alive = true; mapTiles().then((v) => { if (alive) setTiles(v); }); return () => { alive = false; }; }, []);
  // When: null = as soon as possible, otherwise a Date picked from the slots below.
  const [later, setLater] = useState(false);
  const [days, setDays] = useState(() => availableDays());
  const [dayKey, setDayKey] = useState(null);
  const [slot, setSlot] = useState(null);
  const [promo, setPromo] = useState(null); // { code, discount } applied to this booking
  const [outside, setOutside] = useState(null); // message when the location is outside the service area
  const [mapCenter, setMapCenter] = useState({ ...CITIES[0], seq: 0 }); // where the map should move to
  const [nearby, setNearby] = useState(null); // { count, nearest_km, workers } around the pin
  const [addressTyped, setAddressTyped] = useState(false); // customer typed the address themselves
  const [mapTouch, setMapTouch] = useState(false); // stop the page scrolling while dragging the map
  const moveTimer = React.useRef(null);

  // Is this location somewhere we work? Never blocks booking if the check itself fails.
  // Is this point in one of our cities, and which free workers are near it?
  const checkArea = async (c) => {
    try {
      const res = await api.get(`/bookings/nearby-workers?category=${encodeURIComponent(service.category || 'Electrician')}&latitude=${c.latitude}&longitude=${c.longitude}${service.id && !service.is_custom ? `&service_id=${service.id}` : ''}`);
      setOutside(res.data.inside === false ? res.data.message : null);
      setNearby(res.data.inside === false || !service.category ? null : res.data);
    } catch (_) {
      setOutside(null);
      setNearby(null);
    }
  };

  useEffect(() => { if (isCustom && coords) checkArea(coords); }, [trade]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fill the address from the pin, unless the customer typed it.
  const guessAddress = async (c) => {
    if (addressTyped) return;
    try {
      const [place] = await Location.reverseGeocodeAsync(c);
      const guess = place
        ? [place.name, place.street, place.district, place.city].filter(Boolean)
            .filter((v, i, a) => a.indexOf(v) === i).join(', ')
        : '';
      if (guess) setAddress(guess);
    } catch (_) { /* address lookup is optional */ }
  };

  // The map stopped moving. The pin is the booking location only once the customer
  // dragged the map (or GPS placed it) - never just the city centre the map opened on.
  const onMapMove = (c, byUser = true) => {
    if (!byUser) return;
    setCoords(c);
    clearTimeout(moveTimer.current);
    moveTimer.current = setTimeout(() => { checkArea(c); guessAddress(c); }, 400);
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
        if (!quiet) Alert.alert(t('Location off'), t('Location ki ijazat nahi mili. Map ko khiska kar pin apne ghar par lagayein.'));
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      // Move the map to the customer; the map then reports the pin position (onMapMove).
      setMapCenter((m) => ({ ...c, zoom: 16, seq: m.seq + 1 }));
      onMapMove(c);
    } catch (error) {
      if (!quiet) Alert.alert(t('Error'), t('Location nahi mil saki. GPS on karein ya map par pin lagayein.'));
    } finally {
      setLocating(false);
    }
  };

  // Custom job: post it; nearby workers send offers, chosen on the booking's page.
  const postCustomJob = async () => {
    const amount = Number(String(budget).replace(/[^\d]/g, ''));
    if (!trade) { Alert.alert(t('Kaam ki qisam chunein'), t('Upar se chunein: Electrician, Plumber waghera.')); return; }
    if (description.trim().length < 10) { Alert.alert(t('Kaam batayein'), t('Kaam thora detail mein likhein (kam se kam 10 huroof)')); return; }
    if (!amount || amount < 300) { Alert.alert(t('Budget'), t('Budget kam se kam Rs 300 hona chahiye')); return; }
    setLoading(true);
    try {
      const r = await api.post('/bookings/custom', {
        category: trade, description: description.trim(), budget: amount,
        address: address.trim(), latitude: coords.latitude, longitude: coords.longitude, notes,
      });
      setLoading(false);
      Alert.alert(t('✅ Kaam post ho gaya'), r.data.message, [
        { text: t('Offers dekhein'), onPress: () => navigation.navigate('BookingDetail', { id: r.data.booking.id }) },
      ]);
    } catch (error) {
      setLoading(false);
      const data = error.response?.data;
      if (data?.code === 'OUTSIDE_SERVICE_AREA') setOutside(data.message);
      Alert.alert(t('Error'), data?.message || t('Kaam post nahi ho saka. Internet check kar ke dobara koshish karein.'));
    }
  };

  const handleBooking = async () => {
    if (!coords) {
      Alert.alert(t('Location chunein'), t('Map par pin apne ghar par lagayein.'));
      return;
    }
    if (address.trim().length < 5) {
      Alert.alert(t('Error'), t('Please enter your full address'));
      return;
    }

    if (isCustom) { await postCustomJob(); return; }

    if (later && !slot) {
      Alert.alert(t('Time chunein'), t('Din aur waqt chunein, ya "Abhi" chunein.'));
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
        promo_code: promo ? promo.code : undefined,
      });

      const { worker } = response.data;

      setLoading(false);

      if (!worker) {
        // Booked for later: a worker is assigned about an hour before.
        Alert.alert(
          t('📅 Booking ho gayi!'),
          t('{v1} ke liye booking ho gayi.\nTaqreeban 1 ghanta pehle worker assign hoga aur aapko notification milegi.', { v1: slotLabel(slot) }),
          [{ text: t('OK'), onPress: () => navigation.navigate('MyBookings') }]
        );
        return;
      }

      Alert.alert(
        t('🎉 Booking Confirmed!'),
        t('Worker: {name}\nTrade: {trade}\nLevel: {level}\nRating: ⭐ {v1}\n\nWo jald hi aapke paas pohunchenge!', { name: worker.name, trade: t(worker.trade), level: worker.level, v1: worker.rating || t('New') }),
        [
          {
            text: t('OK'),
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
          t('No worker available right now'),
          later
            ? data.message
            : `${data.message}\n\n${t('Abhi koi {category} free nahi hai. "Baad mein" chun kar kisi aur waqt ki booking kar sakte hain.', { category: t(service.category) })}`,
          later
            ? [{ text: t('OK') }]
            : [{ text: t('Baad mein book karein'), onPress: chooseLater }, { text: t('OK') }]
        );
      } else if (data?.code === 'PROMO_INVALID') {
        setPromo(null);
        Alert.alert(t('Promo code'), data.message);
      } else if (data?.code === 'LOCATION_REQUIRED') {
        Alert.alert(t('Location chunein'), t('Map par pin apne ghar par lagayein.'));
      } else if (data?.code === 'OUTSIDE_SERVICE_AREA') {
        setOutside(data.message);
        Alert.alert(t('Service area se bahar'), data.message);
      } else if (error.response?.status === 401) {
        Alert.alert(t('Session expired'), t('Please log out and log in again.'));
      } else {
        Alert.alert(t('Error'), data?.message || 'Booking failed. Check your internet and try again.');
      }
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.inner} scrollEnabled={!mapTouch}>

        {/* Header */}
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>

        {/* Service Details */}
        {isCustom ? (
          <View style={styles.serviceCard}>
            <Text style={styles.serviceCategory}>{trade ? t(trade) : t('Custom job')}</Text>
            <Text style={styles.serviceName}>{t('Apna kaam batayein')}</Text>
            <Text style={styles.serviceDesc}>{t('Kaam aur apna budget likhein. Qareeb ke workers offer bhejenge — aap jise chahein chunein.')}</Text>
          </View>
        ) : (
          <View style={styles.serviceCard}>
            <Text style={styles.serviceCategory}>{t(service.category)}</Text>
            <Text style={styles.serviceName}>{service.name}</Text>
            <Text style={styles.serviceDesc}>{service.description}</Text>
            <View style={styles.serviceFooter}>
              <Text style={styles.servicePrice}>{t('PKR')}{' '}{money(service.fixed_price)}</Text>
              <Text style={styles.serviceDuration}>⏱ {t('{n} min', { n: service.duration_minutes })}</Text>
            </View>
          </View>
        )}

        {/* Booking Form */}
        <View style={styles.form}>
          <Text style={styles.formTitle}>{t('Booking Details')}</Text>

          {isCustom ? (
            <>
              <Text style={styles.label}>{t('🧰 Kis ka kaam hai?')}</Text>
              <View style={styles.tradeWrap}>
                {CATEGORY_ORDER.map((c) => (
                  <TouchableOpacity key={c} style={[styles.tradeChip, trade === c && { backgroundColor: categoryMeta(c).accent, borderColor: categoryMeta(c).accent }]}
                    onPress={() => setTrade(c)}>
                    <Text style={[styles.tradeText, trade === c && styles.tradeTextOn]}>{t(c)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>{t('📝 Kya kaam hai?')}</Text>
              <TextInput
                style={[styles.input, { minHeight: 90 }]}
                placeholder={t('Masalan: kitchen ki sink ke neeche se pani leak ho raha hai, pipe purana hai')}
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={500}
                placeholderTextColor="#999"
              />
              <Text style={styles.label}>{t('💰 Aapka budget (PKR)')}</Text>
              <TextInput
                style={styles.input}
                placeholder={t('Masalan: 1500')}
                value={budget}
                onChangeText={(v) => setBudget(v.replace(/[^\d]/g, '').slice(0, 7))}
                keyboardType="number-pad"
                placeholderTextColor="#999"
              />
              <Text style={styles.hint}>{t('Kam se kam Rs 300. Workers is budget par haan kar sakte hain ya apni price bhej sakte hain.')}</Text>
            </>
          ) : null}

          <Text style={styles.label}>{t('📍 Kahan chahiye?')}</Text>
          <Text style={coords ? styles.locationHint : styles.pinNeeded}>
            {coords ? t('Map ko khiska kar pin apne ghar par lagayein.') : t('👆 Map ko khiska kar pin apne ghar par lagayein, ya neeche "current location" dabayein.')}
          </Text>
          <View
            onTouchStart={() => setMapTouch(true)}
            onTouchEnd={() => setMapTouch(false)}
            onTouchCancel={() => setMapTouch(false)}
          >
            {tiles ? (
              <PickMap
                tiles={tiles}
                center={mapCenter}
                workers={nearby ? nearby.workers : []}
                onMove={onMapMove}
                baseUrl={String(BASE_URL).replace(/\/api\/?$/, '')}
              />
            ) : (
              <View style={styles.mapWait}><ActivityIndicator color="#6353f7" /></View>
            )}
          </View>
          {outside ? (
            <View style={styles.soonBox}>
              <Text style={styles.soonTitle}>{t('🚧 Jald aa raha hai — Coming Soon')}</Text>
              <Text style={styles.outsideText}>{outside}</Text>
            </View>
          ) : nearby ? (
            <Text style={nearby.count ? styles.nearbyOk : styles.nearbyNone}>
              {nearby.count
                ? t('🛠️ {count} {trade} aapke qareeb online · sab se qareeb {km} km', { count: nearby.count, trade: t(service.category), km: nearby.nearest_km })
                : t('Abhi aapke qareeb koi {trade} free nahi. "Baad mein" chun kar booking kar sakte hain.', { trade: t(service.category) })}
            </Text>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cityRow}>
            {CITIES.map((c) => (
              <TouchableOpacity key={c.name} style={styles.cityChip}
                onPress={() => { setMapCenter((m) => ({ latitude: c.latitude, longitude: c.longitude, zoom: 13, seq: m.seq + 1 })); }}>
                <Text style={styles.cityText}>{t(c.name)}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={styles.label}>{t('Your Address')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Ghar ka pura address likhein...')}
            value={address}
            onChangeText={(v) => { setAddress(v); setAddressTyped(true); }}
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
                {t('📍 Meri current location use karein')}
              </Text>
            )}
          </TouchableOpacity>

          {!isCustom && <Text style={styles.label}>{t('Kab chahiye?')}</Text>}
          {!isCustom && <View style={styles.whenRow}>
            <TouchableOpacity
              style={[styles.whenBtn, !later && styles.whenBtnOn]}
              onPress={() => { setLater(false); setSlot(null); }}
            >
              <Text style={[styles.whenText, !later && styles.whenTextOn]}>{t('⚡ Abhi')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.whenBtn, later && styles.whenBtnOn]}
              onPress={chooseLater}
            >
              <Text style={[styles.whenText, later && styles.whenTextOn]}>{t('📅 Baad mein')}</Text>
            </TouchableOpacity>
          </View>}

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
                {currentDay.slots.map((slotTime) => {
                  const on = slot && slot.getTime() === slotTime.getTime();
                  return (
                    <TouchableOpacity key={slotTime.getTime()} style={[styles.slot, on && styles.chipOn]} onPress={() => setSlot(slotTime)}>
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>{timeLabel(slotTime)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {slot && <Text style={styles.slotChosen}>✅ {slotLabel(slot)}</Text>}
            </View>
          )}

          <Text style={styles.label}>{t('Additional Notes (Optional)')}</Text>
          <TextInput
            style={styles.input}
            placeholder={t('Koi khas baat batana chahte hain? Likhein...')}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            placeholderTextColor="#999"
          />

          {!isCustom && <PromoBox serviceId={service.id} value={promo} onChange={setPromo} />}

          {isCustom ? (
            <View style={styles.priceSummary}>
              <Text style={styles.priceSummaryTitle}>{t('Kaise hoga')}</Text>
              <Text style={styles.howText}>{t('1. Qareeb ke {trade} workers ko aapka kaam dikhaya jayega.', { trade: trade ? t(trade) : t('Custom job') })}</Text>
              <Text style={styles.howText}>{t('2. Woh aapke budget par haan karenge ya apni price bhejenge.')}</Text>
              <Text style={styles.howText}>{t('3. Aap rating aur price dekh kar ek worker chunein.')}</Text>
              <Text style={styles.cashNote}>{t('💵 Payment kaam ke baad cash · parts ka kharcha alag')}</Text>
            </View>
          ) : (
          <View style={styles.priceSummary}>
            <Text style={styles.priceSummaryTitle}>{t('Price Summary')}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>{t('Service Fee')}</Text>
              <Text style={styles.priceValue}>{t('PKR')}{' '}{money(service.fixed_price)}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>{t('Platform Fee')}</Text>
              <Text style={styles.priceValue}>{t('PKR 0')}</Text>
            </View>
            {promo ? (
              <View style={styles.priceRow}>
                <Text style={styles.discountLabel}>{t('Promo ({code})', { code: promo.code })}</Text>
                <Text style={styles.discountValue}>− {t('PKR')} {promo.discount}</Text>
              </View>
            ) : null}
            <View style={styles.divider} />
            <View style={styles.priceRow}>
              <Text style={styles.totalLabel}>{t('Total')}</Text>
              <Text style={styles.totalValue}>{t('PKR')}{' '}{money(Math.max(0, Number(service.fixed_price) - (promo ? promo.discount : 0)))}</Text>
            </View>
            <Text style={styles.cashNote}>{t('💵 Cash payment on completion')}</Text>
          </View>
          )}

          <TouchableOpacity
            style={[styles.bookBtn, outside && styles.bookBtnDisabled]}
            onPress={handleBooking}
            disabled={loading || !!outside}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.bookBtnText}>{isCustom ? t('Workers se offers mangwayein') : t('Confirm Booking')}</Text>
            )}
          </TouchableOpacity>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  tradeWrap: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  tradeChip: { borderWidth: 1, borderColor: '#d8dbe6', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7, marginRight: 8, marginBottom: 8, backgroundColor: '#fff' },
  tradeText: { fontSize: 13, color: '#3b3f52', fontWeight: '600' },
  tradeTextOn: { color: '#fff' },
  hint: { fontSize: 12.5, color: '#6b7085', marginTop: -6, marginBottom: 12 },
  howText: { fontSize: 14, color: '#3b3f52', marginBottom: 6, lineHeight: 20 },
  discountLabel: { fontSize: 14, color: '#047857' },
  discountValue: { fontSize: 14, color: '#047857', fontWeight: '600' },
  pinNeeded: { fontSize: 13, color: '#b45309', fontWeight: '600', marginBottom: 8 },
  mapWait: { height: 260, borderRadius: 12, backgroundColor: '#eef0f6', alignItems: 'center', justifyContent: 'center' },
  soonBox: { backgroundColor: '#fff7ed', borderColor: '#fdba74', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 10 },
  soonTitle: { color: '#9a3412', fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  nearbyOk: { color: '#047857', fontSize: 14, fontWeight: '600', marginBottom: 8 },
  nearbyNone: { color: '#b45309', fontSize: 14, marginBottom: 8 },
  cityRow: { gap: 8, paddingBottom: 12 },
  cityChip: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d9d5fb', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  cityText: { color: '#6353f7', fontSize: 13, fontWeight: '600' },
  locationHint: { fontSize: 12, color: '#888', marginTop: -4, marginBottom: 8 },
  outsideBox: { backgroundColor: '#fef2f2', borderColor: '#fca5a5', borderWidth: 1, borderRadius: 10, padding: 12, marginBottom: 12 },
  outsideText: { color: '#9a3412', fontSize: 14, lineHeight: 20 },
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