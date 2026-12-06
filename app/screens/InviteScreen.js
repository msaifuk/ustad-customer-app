import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity, Share, ActivityIndicator, RefreshControl,
} from 'react-native';
import api from '../utils/api';
import { t } from '../utils/i18n';
import { slotLabel } from '../utils/slots';

const STORE_LINK = 'https://play.google.com/store/apps/details?id=com.msaifuk.ustad';

// "Invite friends": the customer's own code, sharing, and the offers they can use.
export default function InviteScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/promos/mine');
      setData(res.data);
      setError(false);
    } catch (_) {
      setError(true);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', load);
    return unsub;
  }, [navigation, load]);

  const share = async () => {
    if (!data) return;
    const r = data.referral;
    try {
      await Share.share({
        message: t('Ustad app se ghar ke kaam ke liye verified worker bulayein! Mera code {code} use karein aur pehli booking par Rs {amount} off payein. {link}', {
          code: r.code, amount: r.friend_gets, link: STORE_LINK,
        }),
      });
    } catch (_) { /* user closed the share sheet */ }
  };

  const r = data?.referral;
  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>{t('← Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{t('🎁 Dost ko invite karein')}</Text>
      </View>

      {!data ? (
        <View style={styles.center}>
          {error ? (
            <>
              <Text style={styles.muted}>{t('Internet ka masla hai.')}</Text>
              <TouchableOpacity style={styles.retry} onPress={load}>
                <Text style={styles.retryText}>{t('Dobara koshish karein')}</Text>
              </TouchableOpacity>
            </>
          ) : <ActivityIndicator size="large" color="#6353f7" />}
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.hero}>
            <Text style={styles.heroLine}>
              {t('Dost ko Rs {friend} off, aapko Rs {you} ka inaam', { friend: r.friend_gets, you: r.you_get })}
            </Text>
            <Text style={styles.codeLabel}>{t('Aapka invite code')}</Text>
            <Text style={styles.code} selectable>{r.code}</Text>
            <TouchableOpacity style={styles.shareBtn} onPress={share}>
              <Text style={styles.shareText}>{t('📤 Share karein (WhatsApp waghera)')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('Kaise kaam karta hai')}</Text>
            <Text style={styles.step}>{t('1. Dost Ustad app install kar ke sign up par aapka code likhe.')}</Text>
            <Text style={styles.step}>{t('2. Usay pehli booking par Rs {amount} off milta hai.', { amount: r.friend_gets })}</Text>
            <Text style={styles.step}>{t('3. Jab uski pehli booking mukammal ho, aapko Rs {amount} off ka code milta hai.', { amount: r.you_get })}</Text>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Text style={styles.statNum}>{r.invited}</Text>
              <Text style={styles.statLabel}>{t('Dost join hue')}</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statNum}>{r.rewarded}</Text>
              <Text style={styles.statLabel}>{t('Inaam mile')}</Text>
            </View>
          </View>

          <Text style={styles.section}>{t('🎟️ Mere offers')}</Text>
          {data.offers.length === 0 ? (
            <Text style={styles.muted}>{t('Abhi koi offer nahi. Dost ko invite karein!')}</Text>
          ) : data.offers.map((o) => (
            <View key={o.code} style={styles.offer}>
              <View style={{ flex: 1 }}>
                <Text style={styles.offerCode} selectable>{o.code}</Text>
                <Text style={styles.offerDesc}>
                  {o.kind === 'percent' ? t('{value}% off', { value: Number(o.value) }) : t('Rs {value} off', { value: Number(o.value) })}
                  {o.first_booking_only ? ` · ${t('sirf pehli booking')}` : ''}
                </Text>
                {o.ends_at ? <Text style={styles.offerExp}>{t('Aakhri din: {date}', { date: slotLabel(o.ends_at) })}</Text> : null}
              </View>
              <TouchableOpacity style={styles.useBtn} onPress={() => navigation.navigate('Home')}>
                <Text style={styles.useText}>{t('Book karein')}</Text>
              </TouchableOpacity>
            </View>
          ))}
          <Text style={styles.note}>{t('Offer booking karte waqt khud lag jata hai.')}</Text>
        </View>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  header: { padding: 20, paddingTop: 50, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 16 },
  backText: { color: '#6353f7', fontSize: 16 },
  title: { fontSize: 20, fontWeight: 'bold', color: '#1a1a2e' },
  center: { alignItems: 'center', padding: 40 },
  body: { padding: 16 },
  hero: { backgroundColor: '#6353f7', borderRadius: 16, padding: 20, alignItems: 'center', marginBottom: 12 },
  heroLine: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center', marginBottom: 14 },
  codeLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13 },
  code: { color: '#fff', fontSize: 30, fontWeight: 'bold', letterSpacing: 2, marginVertical: 6 },
  shareBtn: { backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12, marginTop: 10 },
  shareText: { color: '#6353f7', fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#888', marginBottom: 8, textTransform: 'uppercase' },
  step: { fontSize: 14, color: '#444', marginBottom: 6, lineHeight: 20 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 14, alignItems: 'center' },
  statNum: { fontSize: 26, fontWeight: 'bold', color: '#1a1a2e' },
  statLabel: { fontSize: 12, color: '#888', marginTop: 2 },
  section: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 8 },
  offer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#fde68a', borderStyle: 'dashed' },
  offerCode: { fontSize: 16, fontWeight: 'bold', color: '#9a3412', letterSpacing: 1 },
  offerDesc: { fontSize: 13, color: '#444', marginTop: 2 },
  offerExp: { fontSize: 12, color: '#999', marginTop: 2 },
  useBtn: { backgroundColor: '#6353f7', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  useText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  note: { fontSize: 12, color: '#888', marginTop: 6, textAlign: 'center' },
  muted: { fontSize: 14, color: '#888', textAlign: 'center', marginBottom: 12 },
  retry: { backgroundColor: '#6353f7', borderRadius: 8, paddingHorizontal: 18, paddingVertical: 10 },
  retryText: { color: '#fff', fontWeight: '600' },
});
