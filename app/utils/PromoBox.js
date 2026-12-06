import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import api from './api';
import { t } from './i18n';

// Promo code entry on the booking screen. Applies the customer's own offer
// (welcome / referral reward) automatically when there is one.
// value: { code, discount } or null. onChange(newValue).
export default function PromoBox({ serviceId, value, onChange }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offers, setOffers] = useState([]);
  const [open, setOpen] = useState(false);

  const apply = async (c, quiet = false) => {
    const trimmed = String(c || '').trim();
    if (!trimmed) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/promos/check', { code: trimmed, service_id: serviceId });
      onChange({ code: res.data.code, discount: res.data.discount });
      setCode('');
      setOpen(false);
    } catch (e) {
      if (!quiet) setError(e.response?.data?.message || t('Internet ka masla hai.'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get('/promos/mine');
        if (!alive) return;
        const list = res.data.offers || [];
        setOffers(list);
        // Use the customer's own offer straight away (biggest first), if it fits this booking.
        if (!value && list.length) {
          const best = [...list].sort((a, b) => Number(b.value) - Number(a.value));
          for (const o of best) {
            try {
              const ok = await api.post('/promos/check', { code: o.code, service_id: serviceId });
              if (!alive) return;
              onChange({ code: ok.data.code, discount: ok.data.discount });
              break;
            } catch (_) { /* try the next one */ }
          }
        }
      } catch (_) { /* offers are optional */ }
    })();
    return () => { alive = false; };
  }, [serviceId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (value) {
    return (
      <View style={styles.applied}>
        <Text style={styles.appliedText}>{t('🎁 {code} lag gaya — Rs {discount} off', { code: value.code, discount: value.discount })}</Text>
        <TouchableOpacity onPress={() => onChange(null)}>
          <Text style={styles.remove}>{t('Hatayein')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      {!open ? (
        <TouchableOpacity onPress={() => setOpen(true)}>
          <Text style={styles.link}>{t('🎁 Promo code hai?')}</Text>
        </TouchableOpacity>
      ) : (
        <>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={(v) => { setCode(v.toUpperCase()); setError(''); }}
              placeholder={t('Promo code likhein')}
              placeholderTextColor="#999"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={24}
            />
            <TouchableOpacity style={[styles.btn, !code.trim() && { opacity: 0.4 }]} disabled={!code.trim() || busy} onPress={() => apply(code)}>
              {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}>{t('Lagayein')}</Text>}
            </TouchableOpacity>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      )}
      {offers.length ? (
        <View style={styles.offers}>
          {offers.map((o) => (
            <TouchableOpacity key={o.code} style={styles.offer} onPress={() => apply(o.code)}>
              <Text style={styles.offerText}>🎁 {o.code} · Rs {Number(o.value)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginBottom: 12 },
  link: { color: '#6353f7', fontWeight: '600', fontSize: 14, paddingVertical: 6 },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderColor: '#e5e3fd', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, backgroundColor: '#fff', color: '#1a1a2e', letterSpacing: 1 },
  btn: { backgroundColor: '#6353f7', borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: '700' },
  error: { color: '#ef4444', fontSize: 13, marginTop: 6 },
  applied: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0', borderRadius: 10, padding: 12, marginBottom: 12 },
  appliedText: { color: '#047857', fontWeight: '600', fontSize: 14, flex: 1 },
  remove: { color: '#ef4444', fontWeight: '600', fontSize: 13, marginLeft: 8 },
  offers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  offer: { backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fdba74', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  offerText: { color: '#9a3412', fontSize: 13, fontWeight: '600' },
});
