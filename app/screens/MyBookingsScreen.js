import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  ActivityIndicator, RefreshControl, TouchableOpacity, Alert, Linking
} from 'react-native';
import api from '../utils/api';
import { slotLabel } from '../utils/slots';
import { t } from '../utils/i18n';

const STATUS_COLORS = {
  bidding: '#e8730c',
  scheduled: '#6353f7',
  pending: '#f59e0b',
  accepted: '#3b82f6',
  on_the_way: '#8b5cf6',
  arrived: '#06b6d4',
  in_progress: '#f97316',
  completed: '#10b981',
  cancelled: '#ef4444',
};

const STATUS_LABELS = {
  bidding: '🙋 Offers ka intezar',
  scheduled: '📅 Scheduled',
  pending: '⏳ Pending',
  accepted: '✅ Accepted',
  on_the_way: '🚗 On the way',
  arrived: '📍 Arrived',
  in_progress: '🔧 In Progress',
  completed: '✅ Completed',
  cancelled: '❌ Cancelled',
};

export default function MyBookingsScreen({ navigation }) {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reload every time the screen is shown, e.g. after rating a worker.
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchBookings);
    return unsubscribe;
  }, [navigation]);

  const fetchBookings = async () => {
    try {
      const response = await api.get('/bookings/customer');
      setBookings(response.data.bookings);
    } catch (error) {
      console.log('Error:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchBookings();
  };

  const cancelBooking = (booking) => {
    Alert.alert(
      t('Cancel booking?'),
      t('Kya aap yeh booking cancel karna chahte hain?'),
      [
        { text: t('No'), style: 'cancel' },
        {
          text: t('Yes, cancel'),
          style: 'destructive',
          onPress: async () => {
            try {
              await api.put(`/bookings/${booking.id}/cancel`, { reason: 'Cancelled by customer' });
              fetchBookings();
            } catch (error) {
              Alert.alert(t('Error'), error.response?.data?.message || 'Could not cancel the booking');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6353f7" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('My Bookings')}</Text>
      </View>

      {bookings.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyTitle}>{t('Koi booking nahi hai')}</Text>
          <Text style={styles.emptySubtitle}>
            {t('Abhi pehli booking karein!')}
          </Text>
          <TouchableOpacity
            style={styles.bookNowBtn}
            onPress={() => navigation.navigate('Home')}
          >
            <Text style={styles.bookNowText}>{t('Services Dekhein')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.bookingsList}>
          {bookings.map((booking) => (
            <TouchableOpacity
              key={booking.id}
              style={styles.bookingCard}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('BookingDetail', { id: booking.id })}
            >

              <View style={styles.bookingHeader}>
                <Text style={styles.serviceName}>
                  {booking.service_name || t('Service')}
                </Text>
                <View style={[
                  styles.statusBadge,
                  { backgroundColor: STATUS_COLORS[booking.status] + '20' }
                ]}>
                  <Text style={[
                    styles.statusText,
                    { color: STATUS_COLORS[booking.status] }
                  ]}>
                    {t(STATUS_LABELS[booking.status])}
                  </Text>
                </View>
              </View>

              <View style={styles.bookingDetails}>
                <Text style={styles.detailText}>
                  📍 {booking.address}
                </Text>
                {booking.worker_name && (
                  <Text style={styles.detailText}>
                    👷 {booking.worker_name} — {booking.worker_level}
                    {'  '}⭐ {Number(booking.worker_rating) > 0 ? Number(booking.worker_rating).toFixed(1) : t('New')}
                    {booking.worker_jobs != null ? t('  ·  {worker_jobs} jobs', { worker_jobs: booking.worker_jobs }) : ''}
                  </Text>
                )}
                {booking.unread_messages > 0 ? (
                  <Text style={styles.unreadText}>{t('💬 {n} naya message', { n: booking.unread_messages })}</Text>
                ) : null}
                {booking.worker_distance_km != null ? (
                  <Text style={styles.distanceText}>{t('📏 Worker {km} km door hai', { km: booking.worker_distance_km })}</Text>
                ) : null}
                {booking.kind === 'custom' && booking.description ? (
                  <Text style={styles.detailText} numberOfLines={2}>📝 {booking.description}</Text>
                ) : null}
                {booking.status === 'bidding' ? (
                  <Text style={styles.biddingText}>{t('Budget PKR {p} · offers dekhne ke liye tap karein', { p: Number(booking.budget) })}</Text>
                ) : null}
                {booking.status !== 'bidding' ? (
                  <Text style={styles.detailText}>
                    {t('💰 PKR')}{' '}{booking.payable ?? booking.amount}
                    {Number(booking.discount) > 0 ? `  (${t('Rs {discount} off', { discount: Number(booking.discount) })})` : ''}
                  </Text>
                ) : null}
                {booking.scheduled_for ? (
                  <Text style={styles.scheduledText}>📅 {slotLabel(booking.scheduled_for)}</Text>
                ) : (
                  <Text style={styles.detailText}>
                    🕐 {new Date(booking.created_at).toLocaleDateString('en-PK')}
                  </Text>
                )}
                {booking.status === 'scheduled' && (
                  <Text style={styles.detailText}>{t('Worker taqreeban 1 ghanta pehle assign hoga.')}</Text>
                )}
              </View>

              {/* The server shares the worker's number only while the job is active */}
              {booking.worker_phone ? (
                <TouchableOpacity
                  style={styles.callBtn}
                  onPress={() => Linking.openURL(`tel:${booking.worker_phone}`)
                    .catch(() => Alert.alert(t('Error'), t('Could not open the phone dialer')))}
                >
                  <Text style={styles.callBtnText}>{t('📞 Call')}{' '}{booking.worker_name}</Text>
                </TouchableOpacity>
              ) : null}

              {booking.status === 'cancelled' && booking.cancel_reason ? (
                <Text style={styles.cancelReason}>{booking.cancel_reason}</Text>
              ) : null}

              {['scheduled', 'pending', 'accepted', 'bidding'].includes(booking.status) && (
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => cancelBooking(booking)}
                >
                  <Text style={styles.cancelBtnText}>{t('Cancel Booking')}</Text>
                </TouchableOpacity>
              )}

              {booking.status === 'completed' && booking.rated && (
                <Text style={styles.ratedText}>{t('⭐ Aap rating de chuke hain. Shukriya!')}</Text>
              )}

              {booking.status === 'completed' && !booking.rated && (
                <TouchableOpacity
                  style={styles.rateBtn}
                  onPress={() => navigation.navigate('RateWorker', { booking })}
                >
                  <Text style={styles.rateBtnText}>{t('⭐ Rate Worker')}</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.detailsLink}>{t('Tafseel dekhein ›')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View style={styles.bottomSpace} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  biddingText: { fontSize: 13, color: '#c2410c', fontWeight: '700', marginBottom: 4 },
  unreadText: {
    fontSize: 13,
    color: '#ef4444',
    fontWeight: '700',
    marginBottom: 4,
  },
  distanceText: {
    fontSize: 13,
    color: '#6353f7',
    fontWeight: '600',
    marginBottom: 4,
  },
  detailsLink: {
    color: '#6353f7',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 10,
  },
  scheduledText: {
    fontSize: 14,
    color: '#6353f7',
    fontWeight: '600',
    marginBottom: 4,
  },
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 20,
    paddingTop: 50,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  backText: {
    color: '#6353f7',
    fontSize: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1a1a2e',
  },
  emptyContainer: {
    alignItems: 'center',
    padding: 40,
    marginTop: 60,
  },
  emptyIcon: {
    fontSize: 60,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#888',
    marginBottom: 24,
  },
  bookNowBtn: {
    backgroundColor: '#6353f7',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  bookNowText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  bookingsList: {
    padding: 16,
  },
  bookingCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  serviceName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a2e',
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
  },
  bookingDetails: {
    gap: 6,
  },
  detailText: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  rateBtn: {
    backgroundColor: '#fff9e6',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  rateBtnText: {
    color: '#f59e0b',
    fontWeight: '600',
    fontSize: 14,
  },
  callBtn: {
    backgroundColor: '#6353f7',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  callBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  ratedText: {
    color: '#10b981',
    fontSize: 13,
    marginTop: 12,
    textAlign: 'center',
  },
  cancelBtn: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  cancelBtnText: {
    color: '#ef4444',
    fontWeight: '600',
    fontSize: 14,
  },
  cancelReason: {
    color: '#ef4444',
    fontSize: 12,
    marginTop: 8,
  },
  bottomSpace: {
    height: 40,
  },
});