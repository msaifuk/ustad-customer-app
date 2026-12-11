import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import api from './api';
import { t } from './i18n';

// "Delete account" at the bottom of the Account screen (Google Play requirement).
// Asks for the password, then a final confirm. The server refuses while a booking
// is open or (workers) while a commission balance is not settled, and says why.
export default function DeleteAccount({ onDeleted }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const doDelete = async () => {
    setBusy(true);
    try {
      await api.post('/auth/delete-account', { password });
      setPassword('');
      Alert.alert(t('Account delete ho gaya'), t('Ustad istemal karne ka shukriya.'));
      onDeleted();
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || t('Account delete nahi ho saka. Dobara koshish karein.'));
    } finally {
      setBusy(false);
    }
  };

  const ask = () => {
    if (!password) { Alert.alert(t('Error'), t('Apna password likhein')); return; }
    Alert.alert(t('Pakka delete karna hai?'), t('Yeh wapas nahi ho sakta.'), [
      { text: t('Nahi'), style: 'cancel' },
      { text: t('Haan, delete karein'), style: 'destructive', onPress: doDelete },
    ]);
  };

  if (!open) {
    return (
      <TouchableOpacity style={styles.link} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={styles.linkText}>{t('Account delete karein')}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('Account delete karein')}</Text>
      <Text style={styles.body}>{t('Aapka naam, phone number, password, ID photos, addresses, location aur chat messages hamesha ke liye mit jayenge. Purani bookings aur payments ka record aapke naam ke baghair rehta hai.')}</Text>
      <Text style={styles.body}>{t('Khuli booking ho to pehle use mukammal ya cancel karein.')}</Text>
      <TextInput style={styles.input} placeholder={t('Password')} value={password} onChangeText={setPassword}
        secureTextEntry autoCapitalize="none" placeholderTextColor="#999" />
      <TouchableOpacity style={styles.dangerBtn} onPress={ask} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.dangerText}>{t('Account hamesha ke liye delete karein')}</Text>}
      </TouchableOpacity>
      <TouchableOpacity style={styles.link} onPress={() => { setOpen(false); setPassword(''); }}>
        <Text style={styles.cancelText}>{t('Rehne dein')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 18, alignItems: 'center', padding: 8 },
  linkText: { color: '#888', fontSize: 14, textDecorationLine: 'underline' },
  cancelText: { color: '#555', fontSize: 14 },
  card: { marginTop: 18, backgroundColor: '#fff', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#f3c2c2' },
  title: { fontSize: 16, fontWeight: 'bold', color: '#b91c1c', marginBottom: 8 },
  body: { fontSize: 14, color: '#444', marginBottom: 8, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 10, padding: 12, fontSize: 15, marginVertical: 8, color: '#1a1a2e' },
  dangerBtn: { backgroundColor: '#d93636', borderRadius: 10, padding: 14, alignItems: 'center' },
  dangerText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});
