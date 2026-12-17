import React, { useEffect, useState } from 'react';
import { I18nManager, View, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';
import { STRINGS } from './strings';

// The customer app is English only. Its text is written in Roman Urdu (the key) and
// shown through the English column of strings.js.
export const LANGS = [{ code: 'en', label: 'English' }];
const KEY = 'lang';
let current = 'en';

export const getLang = () => current;
export const isRTL = () => current === 'ur';

// t('Koi booking nahi hai')  ->  text in the chosen language.
// t('Worker {km} km door hai', { km: 2 })  ->  with values filled in.
// Text without a translation is shown as written, so nothing ever goes blank.
export function t(text, vars) {
  let s = text;
  if (current !== 'roman') {
    const e = STRINGS[text];
    if (e) s = (current === 'en' ? e[0] : e[1]) || text;
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
  return s;
}

// Switch language. Urdu flips the whole layout right-to-left, which needs a restart,
// so the app always reloads to apply the change cleanly everywhere.
export async function setLang(code, onNoReload) {
  if (!LANGS.some((l) => l.code === code)) return;
  await AsyncStorage.setItem(KEY, code);
  const rtl = code === 'ur';
  try {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  } catch (_) { /* web / tests */ }
  current = code;
  try {
    await Updates.reloadAsync();
  } catch (_) {
    // Development builds cannot reload this way: re-render instead.
    if (onNoReload) onNoReload(code);
  }
}

// Wrap the app: loads the saved language before showing anything.
export function LangGate({ children }) {
  const [ready, setReady] = useState(false);
  const [version, force] = useState(0);
  useEffect(() => {
    (async () => {
      try {
        // Earlier versions let people choose Roman Urdu or Urdu: everyone is English now.
        const saved = await AsyncStorage.getItem(KEY);
        if (saved !== 'en') await AsyncStorage.setItem(KEY, 'en');
        // Keep the layout direction in step with the language (e.g. after an update).
        // Reload at most once per language, so a phone that ignores RTL never loops.
        const rtl = current === 'ur';
        if (!!I18nManager.isRTL !== rtl) {
          I18nManager.allowRTL(rtl);
          I18nManager.forceRTL(rtl);
          const tried = await AsyncStorage.getItem('rtlReloadFor');
          if (tried !== current) {
            await AsyncStorage.setItem('rtlReloadFor', current);
            try { await Updates.reloadAsync(); return; } catch (_) { /* continue */ }
          }
        }
      } catch (_) { /* default language */ }
      setReady(true);
    })();
  }, []);
  LangGate.refresh = () => force((n) => n + 1);
  if (!ready) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#6353f7" />
      </View>
    );
  }
  // A new key remounts everything, so every screen re-reads its text.
  return <React.Fragment key={version}>{children}</React.Fragment>;
}
