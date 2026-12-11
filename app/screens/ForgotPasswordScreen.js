import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Alert,
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import api from '../utils/api';
import { t } from '../utils/i18n';
import { useCodeConfig, useCountdown, requestCode } from '../utils/WhatsAppCode';

// Password reset with a 6-digit code: sent on WhatsApp when the server has that
// switched on, otherwise given by Ustad support after checking who the user is.
const ROLE = 'customer';

export default function ForgotPasswordScreen({ navigation }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const codeConfig = useCodeConfig();
  const [sending, setSending] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, startCountdown] = useCountdown();

  const sendCode = async () => {
    if (!phone.trim()) { Alert.alert(t('Error'), t('Pehle apna phone number likhein')); return; }
    setSending(true);
    const r = await requestCode('/auth/forgot-password', ROLE, phone.trim());
    setSending(false);
    if (r.retryIn) startCountdown(r.retryIn);
    if (r.ok) { setCodeSent(true); Alert.alert(t('WhatsApp check karein'), r.message); } else Alert.alert(t('Error'), r.message);
  };

  const handleReset = async () => {
    if (!phone.trim() || !code.trim() || !password) {
      Alert.alert(t('Error'), t('Please fill all fields'));
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      Alert.alert(t('Error'), t('Code 6 numbers ka hota hai'));
      return;
    }
    if (password.length < 6) {
      Alert.alert(t('Error'), t('Password kam az kam 6 characters ka ho'));
      return;
    }
    if (password !== confirm) {
      Alert.alert(t('Error'), t('Dono passwords ek jaise nahi hain'));
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        role: ROLE, phone: phone.trim(), code: code.trim(), new_password: password,
      });
      Alert.alert(t('✅ Password badal gaya'), t('Ab naye password se login karein.'), [
        { text: t('OK'), onPress: () => navigation.navigate('Login') },
      ]);
    } catch (error) {
      Alert.alert(t('Error'), error.response?.data?.message || 'Could not reset password. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backText}>{t('‹ Back')}</Text>
        </TouchableOpacity>

        <View style={styles.form}>
          <Text style={styles.title}>{t('Password bhool gaye?')}</Text>
          {codeConfig.whatsapp ? (
            <View style={styles.steps}>
              <Text style={styles.stepText}>{t('1. Apna phone number likh kar "WhatsApp par code bhejein" dabayein.')}</Text>
              <Text style={styles.stepText}>{t('2. WhatsApp par aaya code aur naya password neeche likhein. Code 10 minute chalta hai.')}</Text>
            </View>
          ) : (
            <View style={styles.steps}>
              <Text style={styles.stepText}>{t('1. Ustad support ko call karein.')}</Text>
              <Text style={styles.stepText}>{t('2. Woh aapki pehchan check kar ke 6 numbers ka code denge.')}</Text>
              <Text style={styles.stepText}>{t('3. Code aur naya password neeche likhein. Code 30 minute chalta hai.')}</Text>
            </View>
          )}

          <TextInput style={styles.input} placeholder={t('Phone Number (03XXXXXXXXX)')} value={phone}
            onChangeText={setPhone} keyboardType="phone-pad" placeholderTextColor="#999" />
          {codeConfig.whatsapp && (
            <TouchableOpacity style={[styles.waBtn, (sending || resendIn > 0) && styles.waBtnOff]} onPress={sendCode} disabled={sending || resendIn > 0}>
              {sending ? <ActivityIndicator color="#fff" /> : (
                <Text style={styles.waText}>
                  {resendIn > 0 ? t('Dobara bhejein ({s}s)', { s: resendIn }) : codeSent ? t('Code dobara bhejein') : t('WhatsApp par code bhejein')}
                </Text>
              )}
            </TouchableOpacity>
          )}
          <TextInput style={styles.input} placeholder={t('6-digit code')} value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad" placeholderTextColor="#999" />
          <TextInput style={styles.input} placeholder={t('Naya password')} value={password}
            onChangeText={setPassword} secureTextEntry placeholderTextColor="#999" />
          <TextInput style={styles.input} placeholder={t('Naya password dobara')} value={confirm}
            onChangeText={setConfirm} secureTextEntry placeholderTextColor="#999" />

          <TouchableOpacity style={styles.button} onPress={handleReset} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{t('Password badlein')}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1a1a2e' },
  inner: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  back: { position: 'absolute', top: 50, left: 24 },
  backText: { color: '#9b93ff', fontSize: 16 },
  form: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginTop: 40 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#1a1a2e', marginBottom: 12, textAlign: 'center' },
  steps: { backgroundColor: '#f0eeff', borderRadius: 10, padding: 12, marginBottom: 16 },
  stepText: { color: '#3b3480', fontSize: 13, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 10, padding: 14, fontSize: 16, marginBottom: 14, color: '#1a1a2e' },
  button: { backgroundColor: '#6353f7', borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  waBtn: { backgroundColor: '#1f9d55', borderRadius: 10, padding: 13, alignItems: 'center', marginBottom: 14, marginTop: -4 },
  waBtnOff: { backgroundColor: '#8fc9a6' },
  waText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
});
