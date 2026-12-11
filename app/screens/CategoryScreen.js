import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import api from '../utils/api';
import { money } from '../utils/money';
import { categoryMeta } from '../utils/categories';
import { t } from '../utils/i18n';

// One trade (e.g. Electrician): a coloured banner, then every service with its price.
export default function CategoryScreen({ navigation, route }) {
  const category = route?.params?.category;
  const [services, setServices] = useState(route?.params?.services || null);
  const [error, setError] = useState(false);
  const m = categoryMeta(category);

  useEffect(() => {
    if (services) return;
    api.get('/workers/services')
      .then((r) => setServices((r.data.services || []).filter((s) => s.category === category)))
      .catch(() => setError(true));
  }, [category, services]);

  return (
    <ScrollView style={styles.container}>
      <View style={[styles.hero, { backgroundColor: m.bg }]}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} accessibilityLabel={t('Wapas')}>
          <Icon name="arrow-left" size={24} color="#1a1a2e" />
        </TouchableOpacity>
        <View style={styles.heroRow}>
          <View style={styles.heroText}>
            <Text style={styles.title}>{t(category)}</Text>
            <Text style={styles.tagline}>{t(m.tagline)}</Text>
            <View style={styles.chips}>
              <Text style={[styles.chip, { color: m.accent }]}>✓ {t('Verified')}</Text>
              <Text style={[styles.chip, { color: m.accent }]}>✓ {t('Fixed price')}</Text>
              <Text style={[styles.chip, { color: m.accent }]}>✓ {t('Kaam ke baad cash')}</Text>
            </View>
          </View>
          <View style={[styles.heroArt, { backgroundColor: m.accent + '22' }]}>
            <Icon name={m.icon} size={56} color={m.accent} />
          </View>
        </View>
      </View>

      <View style={styles.list}>
        <Text style={styles.listTitle}>
          {services ? t('{n} services available', { n: services.length }) : t('Loading services...')}
        </Text>
        {!services && !error && <ActivityIndicator color={m.accent} style={{ marginTop: 24 }} />}
        {error && <Text style={styles.error}>{t('Services load nahi ho sakin. Internet check karein.')}</Text>}
        {(services || []).map((s) => (
          <TouchableOpacity key={s.id} style={styles.card} onPress={() => navigation.navigate('BookService', { service: s })}>
            <View style={styles.cardBody}>
              <Text style={styles.name}>{s.name}</Text>
              {!!s.description && <Text style={styles.desc}>{s.description}</Text>}
              <View style={styles.metaRow}>
                <Icon name="clock-outline" size={14} color="#6b7085" />
                <Text style={styles.meta}>{t('{n} minutes', { n: s.duration_minutes })}</Text>
              </View>
            </View>
            <View style={styles.priceCol}>
              <Text style={styles.price}>{t('PKR')} {money(s.fixed_price)}</Text>
              <View style={[styles.bookBtn, { backgroundColor: m.accent }]}>
                <Text style={styles.bookText}>{t('Book')}</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
        {services ? (
          <TouchableOpacity style={[styles.customCard, { borderColor: m.accent }]}
            onPress={() => navigation.navigate('BookService', { custom: { category } })} accessibilityLabel={t('Apna kaam batayein')}>
            <Icon name="message-text-outline" size={26} color={m.accent} />
            <View style={styles.customText}>
              <Text style={styles.customTitle}>{t('Aapka kaam list mein nahi?')}</Text>
              <Text style={styles.customSub}>{t('Kaam aur budget batayein — {trade} workers apni offer bhejenge', { trade: t(category) })}</Text>
            </View>
            <Icon name="chevron-right" size={24} color={m.accent} />
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  hero: { paddingTop: 48, paddingBottom: 22, paddingHorizontal: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#ffffffcc', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroText: { flex: 1, paddingRight: 8 },
  title: { fontSize: 26, fontWeight: 'bold', color: '#1a1a2e' },
  tagline: { fontSize: 14, color: '#3b3f52', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  chip: { fontSize: 12, fontWeight: '700', backgroundColor: '#ffffffb3', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6, marginBottom: 6, overflow: 'hidden' },
  heroArt: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16 },
  listTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 12 },
  error: { color: '#b42318', marginTop: 12 },
  card: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10 },
  cardBody: { flex: 1, paddingRight: 10 },
  name: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e' },
  desc: { fontSize: 13, color: '#5b6075', marginTop: 4, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  meta: { fontSize: 12.5, color: '#6b7085', marginLeft: 4 },
  priceCol: { alignItems: 'flex-end', justifyContent: 'space-between' },
  price: { fontSize: 15, fontWeight: 'bold', color: '#1a1a2e' },
  bookBtn: { borderRadius: 16, paddingHorizontal: 18, paddingVertical: 8, marginTop: 10 },
  customCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 6, borderWidth: 1.5, borderStyle: 'dashed' },
  customText: { flex: 1, marginHorizontal: 12 },
  customTitle: { fontSize: 15, fontWeight: 'bold', color: '#1a1a2e' },
  customSub: { fontSize: 12.5, color: '#5b6075', marginTop: 3, lineHeight: 18 },
  bookText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});
