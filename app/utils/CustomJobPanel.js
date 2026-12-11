import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import api from './api';
import { money } from './money';
import { t } from './i18n';

const BRAND = '#6353f7';

// Minutes:seconds left until a time (re-renders every second while shown).
function useLeft(until) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!until) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [until]);
  if (!until) return null;
  const s = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The custom-job part of a booking's page: what the customer asked for, the offers
// while it is open, and a new price from the worker that needs the customer's OK.
export default function CustomJobPanel({ booking, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [raising, setRaising] = useState(false);
  const [newBudget, setNewBudget] = useState('');
  const left = useLeft(booking.status === 'bidding' ? booking.offers_until : null);
  const offers = booking.offers || [];

  const accept = (o) => {
    Alert.alert(
      t('{name} ko chunein?', { name: o.worker_name }),
      t('{name} PKR {price} mein aayenge. Parts ka kharcha alag hoga.', { name: o.worker_name, price: money(o.price) }),
      [
        { text: t('Nahi'), style: 'cancel' },
        {
          text: t('Haan, chunein'),
          onPress: async () => {
            setBusy(true);
            try {
              const r = await api.post(`/bookings/${booking.id}/offers/${o.id}/accept`);
              Alert.alert(t('✅ Worker aa raha hai'), r.data.message);
            } catch (e) {
              Alert.alert(t('Error'), e.response?.data?.message || t('Offer accept nahi ho saki. Dobara koshish karein.'));
            } finally {
              setBusy(false);
              onChanged();
            }
          },
        },
      ],
    );
  };

  const raise = async () => {
    const v = newBudget.replace(/[^\d]/g, '');
    if (!v) return;
    setBusy(true);
    try {
      const r = await api.post(`/bookings/${booking.id}/budget`, { budget: Number(v) });
      setRaising(false); setNewBudget('');
      Alert.alert(t('Budget barh gaya'), r.data.message);
    } catch (e) {
      Alert.alert(t('Error'), e.response?.data?.message || t('Budget nahi badla ja saka.'));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const answer = async (yes) => {
    setBusy(true);
    try {
      const r = await api.post(`/bookings/${booking.id}/price/answer`, { accept: yes });
      Alert.alert(yes ? t('Nayi price maan li') : t('Price wohi rahegi'), r.data.message);
    } catch (e) {
      Alert.alert(t('Error'), e.response?.data?.message || t('Dobara koshish karein'));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  return (
    <View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('Aapka kaam')}</Text>
        <Text style={styles.desc}>{booking.description}</Text>
        <Text style={styles.budget}>{t('Aapka budget: PKR {p}', { p: money(booking.budget) })}</Text>
      </View>

      {booking.proposed_price ? (
        <View style={[styles.card, styles.proposal]}>
          <Text style={styles.cardTitle}>{t('Worker ne nayi price bheji')}</Text>
          <Text style={styles.proposalPrice}>
            {t('PKR {old} → PKR {new}', { old: money(booking.amount), new: money(booking.proposed_price) })}
          </Text>
          <Text style={styles.desc}>{t('Wajah:')} {booking.proposed_note}</Text>
          <View style={styles.row}>
            <TouchableOpacity style={[styles.btn, styles.btnGhost]} onPress={() => answer(false)} disabled={busy}>
              <Text style={styles.btnGhostText}>{t('Nahi, purani price')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} onPress={() => answer(true)} disabled={busy}>
              <Text style={styles.btnText}>{t('Theek hai, manzoor')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {booking.status === 'bidding' ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{t('Offers ({n})', { n: offers.length })}</Text>
            {left ? <Text style={styles.timer}>⏱ {left}</Text> : null}
          </View>
          {offers.length === 0 ? (
            <View style={styles.waiting}>
              <ActivityIndicator color={BRAND} />
              <Text style={styles.waitText}>{t('Qareeb ke workers ko bata diya gaya hai. Offers yahan aayengi — page khud update hota hai.')}</Text>
            </View>
          ) : offers.map((o) => (
            <View key={o.id} style={styles.offer}>
              <View style={styles.offerInfo}>
                <Text style={styles.offerName}>👷 {o.worker_name}</Text>
                <Text style={styles.offerMeta}>
                  {o.worker_level || ''}{'  ·  '}⭐ {Number(o.worker_rating) > 0 ? Number(o.worker_rating).toFixed(1) : t('New')}
                  {o.worker_jobs != null ? t('  ·  {worker_jobs} jobs', { worker_jobs: o.worker_jobs }) : ''}
                  {o.distance_km != null ? `  ·  ${o.distance_km} km` : ''}
                </Text>
                {o.note ? <Text style={styles.offerNote}>"{o.note}"</Text> : null}
              </View>
              <View style={styles.offerRight}>
                <Text style={styles.offerPrice}>{t('PKR')} {money(o.price)}</Text>
                {Number(o.price) === Number(booking.budget) ? <Text style={styles.atBudget}>{t('Aapka budget')}</Text> : null}
                <TouchableOpacity style={styles.acceptBtn} onPress={() => accept(o)} disabled={busy}>
                  <Text style={styles.btnText}>{t('Chunein')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
          {raising ? (
            <View style={styles.raiseRow}>
              <TextInput
                style={styles.raiseInput}
                keyboardType="number-pad"
                placeholder={t('Naya budget (PKR)')}
                placeholderTextColor="#999"
                value={newBudget}
                onChangeText={setNewBudget}
              />
              <TouchableOpacity style={styles.btnSmall} onPress={raise} disabled={busy}>
                <Text style={styles.btnText}>{t('Bhejein')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.raiseLink} onPress={() => setRaising(true)}>
              <Text style={styles.raiseLinkText}>{t('⬆ Budget barhayein — zyada workers dilchaspi lenge')}</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.small}>{t('Parts / material ka kharcha offer mein shamil nahi. Payment kaam ke baad cash.')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12 },
  cardTitle: { fontSize: 13, fontWeight: 'bold', color: '#6b7085', textTransform: 'uppercase', marginBottom: 8 },
  desc: { fontSize: 15, color: '#1a1a2e', lineHeight: 21 },
  budget: { fontSize: 14, color: BRAND, fontWeight: '700', marginTop: 8 },
  proposal: { borderWidth: 1.5, borderColor: '#f59e0b', backgroundColor: '#fffbeb' },
  proposalPrice: { fontSize: 20, fontWeight: 'bold', color: '#92400e', marginBottom: 6 },
  row: { flexDirection: 'row', marginTop: 12, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { flex: 1, backgroundColor: BRAND, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d0d3e0' },
  btnGhostText: { color: '#1a1a2e', fontWeight: '700' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  timer: { fontSize: 13, color: '#b45309', fontWeight: '700', marginBottom: 8 },
  waiting: { alignItems: 'center', paddingVertical: 16 },
  waitText: { color: '#5b6075', textAlign: 'center', marginTop: 10, lineHeight: 20 },
  offer: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#eef0f5', paddingVertical: 12 },
  offerInfo: { flex: 1, paddingRight: 8 },
  offerName: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e' },
  offerMeta: { fontSize: 12.5, color: '#6b7085', marginTop: 3 },
  offerNote: { fontSize: 13, color: '#3b3f52', marginTop: 6, fontStyle: 'italic' },
  offerRight: { alignItems: 'flex-end' },
  offerPrice: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e' },
  atBudget: { fontSize: 11, color: '#047857', fontWeight: '700', marginTop: 2 },
  acceptBtn: { backgroundColor: '#10b981', borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8, marginTop: 8 },
  raiseRow: { flexDirection: 'row', marginTop: 12, gap: 8 },
  raiseInput: { flex: 1, borderWidth: 1, borderColor: '#d0d3e0', borderRadius: 10, paddingHorizontal: 12, height: 44, fontSize: 15, color: '#1a1a2e' },
  btnSmall: { backgroundColor: BRAND, borderRadius: 10, paddingHorizontal: 18, justifyContent: 'center' },
  raiseLink: { marginTop: 12, alignItems: 'center' },
  raiseLinkText: { color: BRAND, fontWeight: '700' },
  small: { fontSize: 12, color: '#8a8fa3', marginTop: 10, textAlign: 'center' },
});
