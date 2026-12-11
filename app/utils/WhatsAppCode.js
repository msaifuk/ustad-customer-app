import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import api from './api';
import { t } from './i18n';

// Phone check with a 6-digit code sent on WhatsApp. The server decides whether it is
// switched on (GET /auth/code-config); while it is off, nothing here shows.

let cached = null;
export function useCodeConfig() {
  const [config, setConfig] = useState(cached || { whatsapp: false, loaded: false });
  useEffect(() => {
    if (cached) return undefined;
    let alive = true;
    api.get('/auth/code-config')
      .then((r) => { cached = { ...r.data, loaded: true }; if (alive) setConfig(cached); })
      .catch(() => { if (alive) setConfig({ whatsapp: false, loaded: true }); });
    return () => { alive = false; };
  }, []);
  return config;
}

// Seconds left before "Send again" works.
export function useCountdown() {
  const [left, setLeft] = useState(0);
  const timer = useRef(null);
  const start = (s) => {
    clearInterval(timer.current);
    setLeft(s);
    timer.current = setInterval(() => setLeft((v) => {
      if (v <= 1) { clearInterval(timer.current); return 0; }
      return v - 1;
    }), 1000);
  };
  useEffect(() => () => clearInterval(timer.current), []);
  return [left, start];
}

// Asks the server to send a code. Returns { ok, message, retryIn }.
export async function requestCode(path, role, phone) {
  try {
    const r = await api.post(path, { role, phone });
    return { ok: true, message: r.data.message, retryIn: r.data.resend_seconds || 60 };
  } catch (error) {
    const d = error.response?.data || {};
    return { ok: false, message: d.message || t('Code nahi bheja ja saka. Dobara koshish karein.'), retryIn: d.retry_in || 0, code: d.code };
  }
}

export function CodeBox({ phone, code, setCode, resendIn, onResend, onChangeNumber, minutes = 10 }) {
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{t('WhatsApp check karein')}</Text>
      <Text style={styles.body}>{t('Humne {phone} par WhatsApp mein 6 numbers ka code bheja hai. Code {minutes} minute chalta hai.', { phone, minutes })}</Text>
      <TextInput
        style={styles.input}
        placeholder={t('6-digit code')}
        value={code}
        onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={6}
        placeholderTextColor="#999"
        accessibilityLabel={t('6-digit code')}
      />
      <View style={styles.row}>
        <TouchableOpacity onPress={onResend} disabled={resendIn > 0}>
          <Text style={[styles.link, resendIn > 0 && styles.linkOff]}>
            {resendIn > 0 ? t('Dobara bhejein ({s}s)', { s: resendIn }) : t('Code dobara bhejein')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onChangeNumber}>
          <Text style={styles.link}>{t('Number badlein')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#eefaf2', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#bfe8cc' },
  title: { fontSize: 15, fontWeight: 'bold', color: '#14532d', marginBottom: 6 },
  body: { fontSize: 13, color: '#335', lineHeight: 19, marginBottom: 10 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cfe3d6', borderRadius: 10, padding: 12, fontSize: 20, letterSpacing: 6, textAlign: 'center', color: '#1a1a2e' },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  link: { color: '#1f7a43', fontSize: 13, fontWeight: '600' },
  linkOff: { color: '#8aa595' },
});
