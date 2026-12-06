import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { LANGS, getLang, setLang, LangGate } from './i18n';

// Three buttons: Roman Urdu / اردو / English. Choosing one restarts the app in that language.
export default function LanguagePicker({ dark = false }) {
  const [busy, setBusy] = useState(null);
  const now = getLang();
  return (
    <View style={styles.row}>
      {LANGS.map((l) => {
        const on = l.code === now;
        return (
          <TouchableOpacity
            key={l.code}
            style={[styles.chip, dark && styles.chipDark, on && styles.chipOn]}
            disabled={on || !!busy}
            onPress={async () => {
              setBusy(l.code);
              await setLang(l.code, () => { setBusy(null); if (LangGate.refresh) LangGate.refresh(); });
            }}
          >
            {busy === l.code ? <ActivityIndicator size="small" color={on ? '#fff' : '#6353f7'} /> : (
              <Text style={[styles.text, dark && styles.textDark, on && styles.textOn]}>{l.label}</Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center', flexWrap: 'wrap' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: '#d9d5fb', backgroundColor: '#fff', minWidth: 80, alignItems: 'center' },
  chipDark: { backgroundColor: 'transparent', borderColor: '#4b4f7a' },
  chipOn: { backgroundColor: '#6353f7', borderColor: '#6353f7' },
  text: { color: '#6353f7', fontSize: 14, fontWeight: '600' },
  textDark: { color: '#c7c2fb' },
  textOn: { color: '#fff' },
});
