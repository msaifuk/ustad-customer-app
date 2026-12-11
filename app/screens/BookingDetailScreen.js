import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, ScrollView, StyleSheet, ActivityIndicator,
  RefreshControl, TouchableOpacity, Alert, Linking,
} from 'react-native';
import api from '../utils/api';
import { slotLabel } from '../utils/slots';
import { stepLabel, stepTime } from '../utils/timeline';
import CustomJobPanel from '../utils/CustomJobPanel';
import LiveMap, { DEFAULT_TILES, agoLabel } from '../utils/LiveMap';
import { BASE_URL } from '../utils/api';
import { t } from '../utils/i18n';

// Map tile settings from the server, fetched once per app run.
let tilesCache = null;
async function mapTiles() {
  if (tilesCache) return tilesCache;
  try {
    const res = await api.get('/map-config');
    if (res.data && typeof res.data.url === 'string') tilesCache = res.data;
  } catch (_) { /* use the default */ }
  return tilesCache || DEFAULT_TILES;
}

const STATUS = {
  bidding: ['🙋 Offers ka intezar', '#e8730c'],
  scheduled: ['📅 Scheduled', '#6353f7'],
  pending: ['⏳ Worker ka intezar', '#f59e0b'],
  accepted: ['✅ Accepted', '#3b82f6'],
  on_the_way: ['🚗 Raste mein', '#8b5cf6'],
  arrived: ['📍 Pohanch gaya', '#06b6d4'],
  in_progress: ['🔧 Kaam jari hai', '#f97316'],
  completed: ['✅ Mukammal', '#10b981'],
  cancelled: ['❌ Cancelled', '#ef4444'],
};
const LIVE = ['bidding', 'scheduled', 'pending', 'accepted', 'on_the_way', 'arrived', 'in_progress'];

export default function BookingDetailScreen({ navigation, route }) {
  const id = route.params?.id;
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState(null); // the worker's recent reviews, loaded on tap
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const timer = useRef(null);
  const [tiles, setTiles] = useState(DEFAULT_TILES);
  useEffect(() => { mapTiles().then(setTiles); }, []);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/bookings/${id}`);
      setBooking(res.data.booking);
      setError('');
    } catch (e) {
      setError(e.response?.status === 404
        ? t('Yeh booking nahi mili.')
        : t('Internet ka masla hai. Neeche kheench kar dobara koshish karein.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  // Load when shown (e.g. back from rating), and keep it fresh while the job is live.
  useEffect(() => {
    const onFocus = navigation.addListener('focus', load);
    const onBlur = navigation.addListener('blur', () => clearInterval(timer.current));
    return () => { onFocus(); onBlur(); clearInterval(timer.current); };
  }, [navigation, load]);

  useEffect(() => {
    clearInterval(timer.current);
    if (booking && LIVE.includes(booking.status)) {
      // Faster while the worker is driving over, so the map moves.
      timer.current = setInterval(load, ['on_the_way', 'bidding'].includes(booking.status) ? 10000 : 20000);
    }
    return () => clearInterval(timer.current);
  }, [booking?.status, load]);

  const cancel = () => {
    Alert.alert(t('Cancel booking?'), t('Kya aap yeh booking cancel karna chahte hain?'), [
      { text: t('No'), style: 'cancel' },
      {
        text: t('Yes, cancel'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await api.put(`/bookings/${id}/cancel`, { reason: 'Cancelled by customer' });
            await load();
          } catch (e) {
            Alert.alert(t('Error'), e.response?.data?.message || 'Could not cancel the booking');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const toggleReviews = async () => {
    if (reviewsOpen) { setReviewsOpen(false); return; }
    setReviewsOpen(true);
    if (reviews && reviews.workerId === booking.worker_id) return;
    setReviewsLoading(true);
    try {
      const res = await api.get(`/ratings/worker/${booking.worker_id}?limit=20`);
      setReviews({ workerId: booking.worker_id, ...res.data });
    } catch (e) {
      setReviews(null);
      setReviewsOpen(false);
      Alert.alert(t('Error'), t('Reviews load nahi ho sakin. Dobara koshish karein.'));
    } finally {
      setReviewsLoading(false);
    }
  };

  const call = () => Linking.openURL(`tel:${booking.worker_phone}`)
    .catch(() => Alert.alert(t('Error'), t('Could not open the phone dialer')));

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#6353f7" /></View>;
  }

  const [statusText, statusColor] = STATUS[booking?.status] || [booking?.status, '#666'];

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('Booking #')}{id}</Text>
      </View>

      {!booking ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); load(); }}>
            <Text style={styles.retryText}>{t('Dobara koshish karein')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.body}>
          {error ? <Text style={styles.staleText}>{error}</Text> : null}

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.service}>{booking.kind === 'custom' ? `${t('Custom job')} · ${t(booking.service_category)}` : (booking.service_name || t('Service'))}</Text>
              <View style={[styles.badge, { backgroundColor: statusColor + '20' }]}>
                <Text style={[styles.badgeText, { color: statusColor }]}>{t(statusText)}</Text>
              </View>
            </View>
            {booking.status === 'bidding' ? (
              <Text style={styles.muted}>{t('Worker chunne ke baad price tay hogi')}</Text>
            ) : (
              <Text style={styles.price}>{t('PKR')}{' '}{Number(booking.payable ?? booking.amount).toLocaleString('en-PK')}</Text>
            )}
            {booking.discount > 0 ? (
              <Text style={styles.discountNote}>
                {t('Asal qeemat Rs {amount} · Promo {code}: −Rs {discount}', { amount: Number(booking.amount), code: booking.promo_code || '', discount: booking.discount })}
              </Text>
            ) : null}
            <Text style={styles.muted}>{t('💵 Payment: cash, kaam ke baad worker ko')}</Text>
            {booking.scheduled_for ? (
              <Text style={styles.scheduled}>{t('📅 Waqt:')}{' '}{slotLabel(booking.scheduled_for)}</Text>
            ) : null}
            {booking.status === 'scheduled' ? (
              <Text style={styles.muted}>{t('Worker taqreeban 1 ghanta pehle assign hoga.')}</Text>
            ) : null}
          </View>

          {booking.kind === 'custom' ? <CustomJobPanel booking={booking} onChanged={load} /> : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('Pata')}</Text>
            <Text style={styles.text}>📍 {booking.address}</Text>
            {booking.notes ? <Text style={styles.text}>📝 {booking.notes}</Text> : null}
          </View>

          {booking.worker_name ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('Aapka worker')}</Text>
              <Text style={styles.workerName}>👷 {booking.worker_name}</Text>
              <Text style={styles.text}>
                {booking.worker_level}
                {'  ·  '}⭐ {Number(booking.worker_rating) > 0 ? Number(booking.worker_rating).toFixed(1) : t('New')}
                {booking.worker_jobs != null ? t('  ·  {worker_jobs} jobs', { worker_jobs: booking.worker_jobs }) : ''}
              </Text>
              {booking.status === 'on_the_way' ? (
                <>
                  <LiveMap
                    home={booking.latitude != null ? { latitude: booking.latitude, longitude: booking.longitude } : null}
                    worker={booking.worker_location}
                    tiles={tiles}
                    baseUrl={String(BASE_URL).replace(/\/api\/?$/, '')}
                  />
                  {booking.worker_location ? (
                    <Text style={styles.mapNote}>{t('Worker ki location {ago} update hui', { ago: agoLabel(booking.worker_location.at) })}</Text>
                  ) : null}
                </>
              ) : null}
              {booking.worker_distance_km != null ? (
                <Text style={styles.distance}>
                  {booking.status === 'on_the_way'
                    ? t('🚗 Worker aap se {worker_distance_km} km door hai', { worker_distance_km: booking.worker_distance_km })
                    : t('📏 Worker aap se {worker_distance_km} km door hai', { worker_distance_km: booking.worker_distance_km })}
                </Text>
              ) : null}
              {booking.worker_id ? (
                <TouchableOpacity style={styles.reviewsToggle} onPress={toggleReviews}>
                  <Text style={styles.reviewsToggleText}>
                    {reviewsOpen ? t('Reviews band karein ▴') : t('⭐ Is worker ki reviews dekhein ▾')}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {reviewsOpen ? (
                reviewsLoading || !reviews ? (
                  <ActivityIndicator color="#6353f7" style={{ marginVertical: 8 }} />
                ) : (
                  <View style={styles.reviewsBox}>
                    <Text style={styles.reviewsSummary}>
                      {reviews.stats.total_ratings > 0
                        ? t('⭐ {v1} · {total_ratings} ratings', { v1: Number(reviews.stats.average_rating).toFixed(1), total_ratings: reviews.stats.total_ratings })
                        : t('Abhi tak koi rating nahi — naya worker')}
                    </Text>
                    {reviews.ratings.filter((r) => r.review).slice(0, 5).map((r) => (
                      <View key={r.id} style={styles.reviewItem}>
                        <Text style={styles.reviewStars}>{'★'.repeat(r.rating)}<Text style={styles.starsOff}>{'★'.repeat(5 - r.rating)}</Text></Text>
                        <Text style={styles.reviewText}>"{r.review}"</Text>
                        <Text style={styles.reviewMeta}>{r.customer_name || t('Customer')}{r.service_name ? ` · ${r.service_name}` : ''}</Text>
                      </View>
                    ))}
                    {reviews.stats.total_ratings > 0 && !reviews.ratings.some((r) => r.review) ? (
                      <Text style={styles.reviewMeta}>{t('Abhi tak kisi ne likh kar review nahi di.')}</Text>
                    ) : null}
                  </View>
                )
              ) : null}
              {booking.can_chat || booking.message_count > 0 ? (
                <TouchableOpacity
                  style={styles.chatBtn}
                  onPress={() => navigation.navigate('Chat', { id: booking.id, name: booking.worker_name })}
                >
                  <Text style={styles.chatText}>
                    💬 {booking.can_chat ? t('Worker se chat karein') : t('Chat dekhein')}
                    {booking.unread_messages > 0 ? t('  ({unread_messages} naye)', { unread_messages: booking.unread_messages }) : ''}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {booking.worker_phone ? (
                <TouchableOpacity style={styles.callBtn} onPress={call}>
                  <Text style={styles.callText}>{t('📞 Call')}{' '}{booking.worker_name}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('Kya kya hua')}</Text>
            {booking.timeline.map((s, i) => (
              <View key={i} style={styles.step}>
                <View style={styles.stepRail}>
                  <View style={[styles.dot, i === booking.timeline.length - 1 && { backgroundColor: statusColor }]} />
                  {i < booking.timeline.length - 1 ? <View style={styles.line} /> : null}
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepText}>{stepLabel(s)}</Text>
                  <Text style={styles.stepTime}>{stepTime(s)}</Text>
                </View>
              </View>
            ))}
            {booking.status === 'cancelled' && booking.cancel_reason ? (
              <Text style={styles.cancelReason}>{t('Wajah:')}{' '}{booking.cancel_reason}</Text>
            ) : null}
          </View>

          {booking.status === 'completed' && booking.rating ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('Aapki rating')}</Text>
              <Text style={styles.stars}>{'★'.repeat(booking.rating.value)}<Text style={styles.starsOff}>{'★'.repeat(5 - booking.rating.value)}</Text></Text>
              {booking.rating.review ? <Text style={styles.text}>"{booking.rating.review}"</Text> : null}
            </View>
          ) : null}

          {booking.status === 'completed' && !booking.rated ? (
            <TouchableOpacity
              style={styles.rateBtn}
              onPress={() => navigation.navigate('RateWorker', { booking })}
            >
              <Text style={styles.rateText}>{t('⭐ Worker ko rating dein')}</Text>
            </TouchableOpacity>
          ) : null}

          {booking.can_cancel ? (
            <TouchableOpacity style={styles.cancelBtn} onPress={cancel} disabled={busy}>
              {busy ? <ActivityIndicator color="#ef4444" /> : <Text style={styles.cancelText}>{t('Cancel Booking')}</Text>}
            </TouchableOpacity>
          ) : null}
        </View>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: 20, paddingTop: 50, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 16 },
  backText: { color: '#6353f7', fontSize: 16 },
  title: { fontSize: 20, fontWeight: 'bold', color: '#1a1a2e' },
  body: { padding: 16 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  service: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e', flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  price: { fontSize: 22, fontWeight: 'bold', color: '#6353f7', marginTop: 8, marginBottom: 4 },
  muted: { fontSize: 13, color: '#888', marginTop: 2 },
  scheduled: { fontSize: 14, color: '#6353f7', fontWeight: '600', marginTop: 6 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#888', marginBottom: 8, textTransform: 'uppercase' },
  text: { fontSize: 14, color: '#444', marginBottom: 4, lineHeight: 20 },
  workerName: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 4 },
  callBtn: { backgroundColor: '#6353f7', borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 10 },
  callText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  step: { flexDirection: 'row', minHeight: 44 },
  stepRail: { width: 20, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#c7c2fb', marginTop: 5 },
  line: { width: 2, flex: 1, backgroundColor: '#e5e3fd', marginTop: 2 },
  stepBody: { flex: 1, paddingLeft: 8, paddingBottom: 12 },
  stepText: { fontSize: 14, color: '#1a1a2e', fontWeight: '500' },
  stepTime: { fontSize: 12, color: '#999', marginTop: 2 },
  cancelReason: { color: '#ef4444', fontSize: 13, marginTop: 4 },
  stars: { fontSize: 24, color: '#f59e0b', marginBottom: 4 },
  starsOff: { color: '#ddd' },
  chatBtn: { borderWidth: 1, borderColor: '#6353f7', borderRadius: 8, padding: 12, alignItems: 'center', marginTop: 10, backgroundColor: '#faf9ff' },
  chatText: { color: '#6353f7', fontWeight: '600', fontSize: 15 },
  discountNote: { fontSize: 13, color: '#047857', marginBottom: 2 },
  mapNote: { fontSize: 12, color: '#888', marginTop: 4, textAlign: 'right' },
  distance: { fontSize: 14, color: '#6353f7', fontWeight: '600', marginTop: 4 },
  reviewsToggle: { paddingVertical: 6, marginTop: 2 },
  reviewsToggleText: { color: '#6353f7', fontWeight: '600', fontSize: 14 },
  reviewsBox: { backgroundColor: '#faf9ff', borderRadius: 8, padding: 12, marginTop: 6 },
  reviewsSummary: { fontSize: 14, fontWeight: '700', color: '#1a1a2e', marginBottom: 6 },
  reviewItem: { borderTopWidth: 1, borderTopColor: '#eeeafd', paddingTop: 8, marginTop: 6 },
  reviewStars: { fontSize: 14, color: '#f59e0b' },
  reviewText: { fontSize: 14, color: '#333', marginTop: 4, lineHeight: 20 },
  reviewMeta: { fontSize: 12, color: '#888', marginTop: 4 },
  rateBtn: { backgroundColor: '#fff9e6', borderRadius: 10, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#f59e0b', marginBottom: 12 },
  rateText: { color: '#f59e0b', fontWeight: '700', fontSize: 15 },
  cancelBtn: { backgroundColor: '#fff', borderRadius: 10, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#ef4444' },
  cancelText: { color: '#ef4444', fontWeight: '700', fontSize: 15 },
  errorBox: { alignItems: 'center', padding: 40 },
  errorText: { fontSize: 15, color: '#666', textAlign: 'center', marginBottom: 16 },
  retryBtn: { backgroundColor: '#6353f7', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '600' },
  staleText: { color: '#b45309', fontSize: 12, marginBottom: 8, textAlign: 'center' },
});
