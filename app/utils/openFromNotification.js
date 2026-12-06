import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';

// When the person taps a notification about a booking, open that booking (or its chat).
// Call from the first logged-in screen; it stays mounted under every other screen.
const handled = new Set();

export function useOpenBookingFromNotification(navigation, types) {
  useEffect(() => {
    const open = (response) => {
      try {
        const id = response?.notification?.request?.identifier;
        const data = response?.notification?.request?.content?.data || {};
        if (!id || handled.has(id)) return;
        handled.add(id);
        if (data.type === 'promo' && (!types || types.includes('promo'))) {
          navigation.navigate('Invite');
        } else if (data.bookingId && (!types || types.includes(data.type))) {
          navigation.navigate(data.type === 'chat' ? 'Chat' : 'BookingDetail', { id: data.bookingId });
        }
      } catch (_) { /* a bad notification must never crash the app */ }
    };
    // App opened from a notification while it was closed.
    Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [navigation]);
}
