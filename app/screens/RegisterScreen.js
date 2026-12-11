import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Linking,
  StyleSheet, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { t } from '../utils/i18n';
import { useCodeConfig, useCountdown, requestCode, CodeBox } from '../utils/WhatsAppCode';

const SITE = 'https://ustad-backend-production-eba9.up.railway.app';

export default function RegisterScreen({ navigation }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [referral, setReferral] = useState('');
  const { register } = useAuth();
  // WhatsApp phone check (only when the server has it switched on)
  const codeConfig = useCodeConfig();
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [resendIn, startCountdown] = useCountdown();

  const sendCode = async () => {
    setLoading(true);
    const r = await requestCode('/auth/signup-code', 'customer', phone);
    setLoading(false);
    if (r.retryIn) startCountdown(r.retryIn);
    if (r.ok) { setCodeSent(true); setCode(''); } else Alert.alert(t('Error'), r.message);
  };
  const changeNumber = () => { setCodeSent(false); setCode(''); };

  const handleRegister = async () => {
    if (!name || !phone || !password || !confirmPassword) {
      Alert.alert(t('Error'), t('Please fill all fields'));
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert(t('Error'), t('Passwords do not match'));
      return;
    }
    if (phone.length < 11) {
      Alert.alert(t('Error'), t('Please enter a valid phone number'));
      return;
    }
    if (codeConfig.whatsapp && !codeSent) { await sendCode(); return; }
    if (codeConfig.whatsapp && code.length !== 6) {
      Alert.alert(t('Error'), t('WhatsApp par aaya 6 numbers ka code likhein'));
      return;
    }
    setLoading(true);
    const result = await register(name, phone, password, referral.trim(), codeConfig.whatsapp ? code : undefined);
    setLoading(false);
    if (!result.success) {
      Alert.alert(t('Error'), result.message);
    } else if (result.welcome) {
      Alert.alert(
        t('🎁 Khush aamdeed!'),
        t('Dost ke code se aapko pehli booking par Rs {amount} off mila. Booking karte waqt yeh khud lag jayega.', { amount: result.welcome.discount })
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.inner}>

        <View style={styles.header}>
          <Text style={styles.logo}>{t('اُستاد')}</Text>
          <Text style={styles.tagline}>{t('Pakistan ka sabse bharosa mand platform')}</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.title}>{t('Register')}</Text>

          <TextInput
            style={styles.input}
            placeholder={t('Full Name')}
            value={name}
            onChangeText={setName}
            placeholderTextColor="#999"
          />

          <TextInput
            style={styles.input}
            placeholder={t('Phone Number (03XXXXXXXXX)')}
            value={phone}
            onChangeText={(v) => { setPhone(v); if (codeSent) changeNumber(); }}
            keyboardType="phone-pad"
            placeholderTextColor="#999"
          />

          <TextInput
            style={styles.input}
            placeholder={t('Password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholderTextColor="#999"
          />

          <TextInput
            style={styles.input}
            placeholder={t('Confirm Password')}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholderTextColor="#999"
          />

          <TextInput
            style={styles.input}
            placeholder={t('Dost ka invite code (agar hai)')}
            value={referral}
            onChangeText={(v) => setReferral(v.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={24}
            placeholderTextColor="#999"
          />

          {codeSent && (
            <CodeBox phone={phone} code={code} setCode={setCode} resendIn={resendIn}
              onResend={sendCode} onChangeNumber={changeNumber} minutes={codeConfig.code_minutes || 10} />
          )}

          <TouchableOpacity
            style={styles.button}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>{codeConfig.whatsapp && !codeSent ? t('WhatsApp par code bhejein') : t('Register')}</Text>
            )}
          </TouchableOpacity>

          {/* Required for the app stores: link to the public policy pages */}
          <Text style={styles.legalText}>
            {t('Register kar ke aap Ustad ki')}{' '}
            <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/terms`)}>{t('Terms')}</Text>
            {' '}{t('aur')}{' '}
            <Text style={styles.legalLink} onPress={() => Linking.openURL(`${SITE}/privacy`)}>{t('Privacy Policy')}</Text>
            {' '}{t('se ittefaq karte hain.')}
          </Text>

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.linkText}>
              {t('Account hai?')}{' '}<Text style={styles.linkBold}>{t('Login karein')}</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  legalText: {
    fontSize: 12,
    color: '#888',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 18,
  },
  legalLink: {
    color: '#6353f7',
    textDecorationLine: 'underline',
  },
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  inner: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    fontSize: 52,
    fontWeight: 'bold',
    color: '#6353f7',
    marginBottom: 8,
  },
  tagline: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1a1a2e',
    marginBottom: 24,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    marginBottom: 16,
    color: '#333',
    borderWidth: 1,
    borderColor: '#eee',
  },
  button: {
    backgroundColor: '#6353f7',
    borderRadius: 10,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  linkButton: {
    alignItems: 'center',
    marginTop: 16,
  },
  linkText: {
    color: '#666',
    fontSize: 14,
  },
  linkBold: {
    color: '#6353f7',
    fontWeight: 'bold',
  },
});