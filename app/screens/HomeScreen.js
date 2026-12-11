import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, RefreshControl, useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { useOpenBookingFromNotification } from '../utils/openFromNotification';
import { money } from '../utils/money';
import { groupServices, categoryMeta } from '../utils/categories';
import { t } from '../utils/i18n';

const BRAND = '#6353f7';
const initials = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '🙂';

// Home: one big swipeable banner per trade (like a wallet app's home), a grid of all
// trades, and search. Tapping a trade opens its services (CategoryScreen).
export default function HomeScreen({ navigation }) {
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [slide, setSlide] = useState(0);
  const carousel = useRef(null);
  const touching = useRef(false);

  useOpenBookingFromNotification(navigation, ['booking_status', 'booking_cancelled', 'chat', 'promo', 'offer', 'price_change']);

  const fetchServices = async () => {
    try {
      const response = await api.get('/workers/services');
      setServices(response.data.services || []);
      setLoadError(false);
    } catch (error) {
      console.log('Error fetching services:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };
  useEffect(() => { fetchServices(); }, []);

  const groups = useMemo(() => groupServices(services), [services]);
  const cardW = width - 32;
  const small = width < 360;

  // Banners move on by themselves every 4 seconds unless the user is touching them.
  useEffect(() => {
    if (groups.length < 2 || query) return undefined;
    const id = setInterval(() => {
      if (touching.current) return;
      setSlide((s) => {
        const next = (s + 1) % groups.length;
        carousel.current?.scrollTo({ x: next * (cardW + 12), animated: true });
        return next;
      });
    }, 4000);
    return () => clearInterval(id);
  }, [groups.length, cardW, query]);

  const q = query.trim().toLowerCase();
  const matches = q
    ? services.filter((s) => [s.name, s.category, s.description, t(s.category)].some((v) => String(v || '').toLowerCase().includes(q)))
    : [];

  const openCategory = (g) => navigation.navigate('Category', { category: g.name, services: g.services });

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={BRAND} />
        <Text style={styles.loadingText}>{t('Loading services...')}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchServices(); }} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('Account')} accessibilityLabel={t('Account')}>
          <Text style={styles.avatarText}>{initials(user?.name)}</Text>
        </TouchableOpacity>
        <View style={styles.hello}>
          <Text style={styles.greeting}>{t('Assalam o Alaikum! 👋')}</Text>
          <Text style={styles.userName} numberOfLines={1}>{user?.name}</Text>
        </View>
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.navigate('MyBookings')} accessibilityLabel={t('My Bookings')}>
          <Icon name="clipboard-list-outline" size={24} color="#1a1a2e" />
        </TouchableOpacity>
      </View>

      {!q && groups.length > 0 && (
        <>
          {/* Banners: one per trade */}
          <ScrollView
            ref={carousel}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 12}
            decelerationRate="fast"
            contentContainerStyle={styles.carousel}
            onTouchStart={() => { touching.current = true; }}
            onTouchEnd={() => { touching.current = false; }}
            onMomentumScrollEnd={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / (cardW + 12)))}
          >
            {groups.map((g) => {
              const m = categoryMeta(g.name);
              return (
                <TouchableOpacity
                  key={g.name}
                  activeOpacity={0.9}
                  style={[styles.banner, { width: cardW, backgroundColor: m.bg }]}
                  onPress={() => openCategory(g)}
                  accessibilityLabel={t(g.name)}
                >
                  <View style={styles.bannerText}>
                    <Text style={styles.bannerTitle}>{t(g.name)}</Text>
                    <Text style={styles.bannerTag}>{t(m.tagline)}</Text>
                    <Text style={styles.bannerFrom}>
                      {t('{n} services', { n: g.services.length })} · {t('PKR {p} se shuru', { p: money(g.from) })}
                    </Text>
                    <View style={[styles.bannerBtn, { backgroundColor: m.accent }]}>
                      <Text style={styles.bannerBtnText}>{t('Dekhein')}  ›</Text>
                    </View>
                  </View>
                  <View style={[styles.bannerArt, small && styles.bannerArtSmall, { backgroundColor: m.accent + '22' }]}>
                    <Icon name={m.icon} size={small ? 48 : 64} color={m.accent} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <View style={styles.dots}>
            {groups.map((g, i) => <View key={g.name} style={[styles.dot, i === slide && styles.dotOn]} />)}
          </View>
        </>
      )}

      {/* Search */}
      <View style={styles.search}>
        <Icon name="magnify" size={22} color="#8a8fa3" />
        <TextInput
          style={styles.searchInput}
          placeholder={t('Kaun si service chahiye? (fan, AC, nalka…)')}
          placeholderTextColor="#9aa0b4"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {!!query && (
          <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel={t('Clear')}>
            <Icon name="close-circle" size={20} color="#9aa0b4" />
          </TouchableOpacity>
        )}
      </View>

      {(loadError || services.length === 0) && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>
            {loadError ? t('Services load nahi ho sakin. Internet check karein.') : t('Abhi koi service available nahi.')}
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); fetchServices(); }}>
            <Text style={styles.retryText}>{t('Dobara koshish karein')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {q ? (
        /* Search results */
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('{n} services mili', { n: matches.length })}</Text>
          {matches.length === 0 && <Text style={styles.empty}>{t('Koi service nahi mili. Doosra lafz likh kar dekhein.')}</Text>}
          <TouchableOpacity style={styles.customRow} onPress={() => navigation.navigate('BookService', { custom: {} })}>
            <Icon name="message-text-outline" size={22} color={BRAND} />
            <Text style={styles.customRowText}>{t('Apna kaam batayein aur budget dein — workers offer bhejenge')}</Text>
            <Icon name="chevron-right" size={22} color={BRAND} />
          </TouchableOpacity>
          {matches.map((s) => {
            const m = categoryMeta(s.category);
            return (
              <TouchableOpacity key={s.id} style={styles.resultRow} onPress={() => navigation.navigate('BookService', { service: s })}>
                <View style={[styles.resultIcon, { backgroundColor: m.bg }]}><Icon name={m.icon} size={22} color={m.accent} /></View>
                <View style={styles.resultInfo}>
                  <Text style={styles.resultName}>{s.name}</Text>
                  <Text style={styles.resultCat}>{t(s.category)}</Text>
                </View>
                <Text style={styles.resultPrice}>{t('PKR')} {money(s.fixed_price)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : groups.length > 0 && (
        <>
          {/* All trades */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('Hamari services')}</Text>
            <View style={styles.grid}>
              {groups.map((g, i) => {
                const m = categoryMeta(g.name);
                return (
                  <TouchableOpacity key={g.name} style={[styles.tile, i % 3 !== 2 && styles.tileGap]} onPress={() => openCategory(g)} accessibilityLabel={t(g.name)}>
                    <View style={[styles.tileIcon, { backgroundColor: m.bg }]}><Icon name={m.icon} size={28} color={m.accent} /></View>
                    <Text style={styles.tileName} numberOfLines={2}>{t(g.name)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </>
      )}

      {/* Shortcuts */}
      {!q && (
        <View style={styles.section}>
          <View style={styles.quickRow}>
            <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('MyBookings')}>
              <Icon name="clipboard-list-outline" size={24} color={BRAND} />
              <Text style={styles.quickText}>{t('My Bookings')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Invite')}>
              <Icon name="gift-outline" size={24} color="#e8730c" />
              <Text style={styles.quickText}>{t('Invite')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quick} onPress={() => navigation.navigate('Account')}>
              <Icon name="account-circle-outline" size={24} color="#4a5068" />
              <Text style={styles.quickText}>{t('Account')}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.trust}>
            <Text style={styles.trustItem}>✓ {t('Verified workers')}</Text>
            <Text style={styles.trustItem}>✓ {t('Fixed price')}</Text>
            <Text style={styles.trustItem}>✓ {t('Kaam ke baad cash')}</Text>
          </View>
        </View>
      )}
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f6fa' },
  loadingText: { marginTop: 12, color: '#666', fontSize: 15 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 52, paddingBottom: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#dcd8ff', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: BRAND, fontWeight: 'bold', fontSize: 16 },
  hello: { flex: 1, marginHorizontal: 12 },
  greeting: { fontSize: 13, color: '#6b7085' },
  userName: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e' },
  headerBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 14, borderRadius: 24, paddingHorizontal: 14, height: 48, borderWidth: 1, borderColor: '#e6e8f0' },
  searchInput: { flex: 1, marginHorizontal: 8, fontSize: 15, color: '#1a1a2e' },
  carousel: { paddingHorizontal: 16, paddingTop: 6, gap: 12 },
  banner: { height: 176, borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  bannerText: { flex: 1, paddingRight: 8 },
  bannerTitle: { fontSize: 24, fontWeight: 'bold', color: '#1a1a2e' },
  bannerTag: { fontSize: 14, color: '#3b3f52', marginTop: 4 },
  bannerFrom: { fontSize: 12.5, color: '#5b6075', marginTop: 8 },
  bannerBtn: { alignSelf: 'flex-start', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8, marginTop: 12 },
  bannerBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  bannerArtSmall: { width: 80, height: 80, borderRadius: 40 },
  bannerArt: { width: 108, height: 108, borderRadius: 54, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#cfd2de', marginHorizontal: 3 },
  dotOn: { width: 18, backgroundColor: BRAND },
  section: { paddingHorizontal: 16, marginTop: 18 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tileGap: { marginEnd: '2.75%' },
  tile: { width: '31.5%', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 16, paddingHorizontal: 6, alignItems: 'center', marginBottom: 10 },
  tileIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  tileName: { fontSize: 13, fontWeight: '600', color: '#1a1a2e', textAlign: 'center' },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quick: { width: '31.5%', backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  quickText: { fontSize: 12.5, color: '#1a1a2e', marginTop: 6, fontWeight: '600' },
  trust: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 16 },
  trustItem: { fontSize: 12.5, color: '#2f7a46', marginHorizontal: 8, marginBottom: 4 },
  resultRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, padding: 12, marginBottom: 8 },
  resultIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  resultInfo: { flex: 1, marginHorizontal: 12 },
  resultName: { fontSize: 15, fontWeight: '600', color: '#1a1a2e' },
  resultCat: { fontSize: 12.5, color: '#6b7085', marginTop: 2 },
  resultPrice: { fontSize: 14, fontWeight: 'bold', color: BRAND },
  customRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#efedff', borderRadius: 14, padding: 12, marginTop: 6 },
  customRowText: { flex: 1, marginHorizontal: 10, color: '#3b2fd1', fontWeight: '700', fontSize: 13.5 },
  empty: { color: '#6b7085', fontSize: 14 },
  errorBox: { margin: 16, padding: 16, backgroundColor: '#fff4f4', borderRadius: 12, alignItems: 'center' },
  errorText: { color: '#b42318', fontSize: 14, textAlign: 'center', marginBottom: 10 },
  retryBtn: { backgroundColor: BRAND, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  retryText: { color: '#fff', fontWeight: 'bold' },
});
