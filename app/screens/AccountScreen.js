import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  ActivityIndicator, ScrollView, Linking,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { t } from '../utils/i18n';
import LanguagePicker from '../utils/LanguagePicker';
import DeleteAccount from '../utils/DeleteAccount';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

const SITE = 'https://ustad-backend-production-eba9.up.railway.app';

// Account details, change password, support contact and logout.
export default function AccountScreen({ navigation }) {
  const auth = useAuth();
  const me = auth.user || auth.worker || {};
  const [support, setSupport] = useState(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/support').then((r) => setSupport(r.data)).catch(() => setSupport({}));
  }, []);

  const changePassword = async () => {
    if (!current || !next) { Alert.alert(t('Error'), t('Purana aur naya password likhein')); return; }
    if (next.length < 6) { Alert.alert(t('Error'), t('Naya password kam az kam 6 characters ka ho')); return; }
    if (next !== confirm) { Alert.alert(t('Error'), t('Dono naye passwords ek jaise nahi hain')); return; }
    setSaving(true);
    try {
      await api.put('/auth/change-password', { current_password: current, new_password: next });
      setCurrent(''); setNext(''); setConfirm('');
      Alert.alert(t('✅ Password badal gaya'), t('Agli dafa naye password se login karein.'));
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || 'Password change nahi ho saka. Dobara koshish karein.');
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(t('Logout'), t('Kya aap logout karna chahte hain?'), [
      { text: t('Nahi'), style: 'cancel' },
      { text: t('Logout'), style: 'destructive', onPress: () => auth.logout() },
    ]);
  };

  const open = (url) => Linking.openURL(url).catch(() => Alert.alert(t('Error'), t('Could not open this link')));
  const waNumber = support?.phone ? support.phone.replace(/\D/g, '').replace(/^0/, '92') : null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>{t('‹ Back')}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Account')}</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.name}>{me.name || '-'}</Text>
          <Text style={styles.detail}>📱 {me.phone || '-'}</Text>
          {me.trade ? <Text style={styles.detail}>🔧 {me.trade}{me.level ? ` · ${me.level}` : ''}</Text> : null}
        </View>

        <View style={styles.card}>
          <TouchableOpacity style={styles.rowBtn} onPress={() => navigation.navigate('Invite')}>
            <Text style={styles.rowText}>{t('🎁 Dost ko invite karein · Mere offers')}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>{t('🌐 Zubaan (Language)')}</Text>
        <View style={styles.card}>
          <LanguagePicker />
        </View>

        <Text style={styles.sectionTitle}>{t('🔒 Password badlein')}</Text>
        <View style={styles.card}>
          <TextInput style={styles.input} placeholder={t('Purana password')} value={current}
            onChangeText={setCurrent} secureTextEntry placeholderTextColor="#999" />
          <TextInput style={styles.input} placeholder={t('Naya password')} value={next}
            onChangeText={setNext} secureTextEntry placeholderTextColor="#999" />
          <TextInput style={styles.input} placeholder={t('Naya password dobara')} value={confirm}
            onChangeText={setConfirm} secureTextEntry placeholderTextColor="#999" />
          <TouchableOpacity style={styles.primaryBtn} onPress={changePassword} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{t('Password save karein')}</Text>}
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>{t('💬 Madad (Support)')}</Text>
        <View style={styles.card}>
          {support === null ? (
            <ActivityIndicator color="#6353f7" />
          ) : support.phone || support.email ? (
            <>
              {support.phone ? (
                <TouchableOpacity style={styles.rowBtn} onPress={() => open(`tel:${support.phone}`)}>
                  <Text style={styles.rowText}>{t('📞 Call')}{' '}{support.phone}</Text>
                </TouchableOpacity>
              ) : null}
              {waNumber ? (
                <TouchableOpacity style={styles.rowBtn} onPress={() => open(`https://wa.me/${waNumber}`)}>
                  <Text style={styles.rowText}>{t('💬 WhatsApp')}</Text>
                </TouchableOpacity>
              ) : null}
              {support.email ? (
                <TouchableOpacity style={styles.rowBtn} onPress={() => open(`mailto:${support.email}`)}>
                  <Text style={styles.rowText}>✉️ {support.email}</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : (
            <Text style={styles.muted}>{t('Support contact jald add hoga.')}</Text>
          )}
          <TouchableOpacity style={styles.rowBtn} onPress={() => open(`${SITE}/terms`)}>
            <Text style={styles.rowText}>{t('📄 Terms of Service')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rowBtn} onPress={() => open(`${SITE}/privacy`)}>
            <Text style={styles.rowText}>{t('🔐 Privacy Policy')}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
          <Text style={styles.logoutText}>{t('Logout')}</Text>
        </TouchableOpacity>

        <DeleteAccount onDeleted={() => auth.logout()} />

        {/* Which app version and update this phone runs (helps when checking updates) */}
        <Text style={styles.versionText}>
          v{Constants.expoConfig?.version || '?'} · {Updates.updateId ? Updates.updateId.slice(0, 8) : 'built-in'}
          {Updates.createdAt ? ` · ${new Date(Updates.createdAt).toISOString().slice(0, 16).replace('T', ' ')}` : ''}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 20, paddingTop: 50, backgroundColor: '#1a1a2e',
  },
  backBtn: { width: 70 },
  backText: { color: '#9b93ff', fontSize: 16 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  content: { padding: 16, paddingBottom: 48 },
  card: {
    backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2,
  },
  name: { fontSize: 20, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 6 },
  detail: { fontSize: 14, color: '#555', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#1a1a2e', marginTop: 16, marginBottom: 8 },
  input: {
    borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 10, padding: 12,
    fontSize: 15, marginBottom: 10, color: '#1a1a2e',
  },
  primaryBtn: { backgroundColor: '#6353f7', borderRadius: 10, padding: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  rowBtn: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  rowText: { fontSize: 15, color: '#1a1a2e' },
  muted: { color: '#888', fontSize: 14, paddingVertical: 8 },
  logoutBtn: {
    marginTop: 24, borderRadius: 10, padding: 14, alignItems: 'center',
    borderWidth: 1, borderColor: '#ef4444', backgroundColor: '#fff',
  },
  logoutText: { color: '#ef4444', fontWeight: 'bold', fontSize: 15 },
  versionText: { textAlign: 'center', color: '#aab', fontSize: 11, marginTop: 16, marginBottom: 8 },
});
