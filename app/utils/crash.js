import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Updates from 'expo-updates';
import api from './api';
import { t } from './i18n';

// Crash reports go to our own server (no outside service). If sending fails
// (no internet, or the app is about to close), the report is kept on the phone
// and sent the next time the app opens.
const SOURCE = 'customer';
const QUEUE_KEY = 'crashQueue';
let lastScreen = null;

export const setCurrentScreen = (name) => { lastScreen = name; };

function build(error, fatal, extra) {
  const e = error instanceof Error ? error : new Error(String(error));
  return {
    source: SOURCE,
    message: String(e.message || e).slice(0, 1000),
    stack: String(e.stack || '').slice(0, 8000),
    fatal: !!fatal,
    app_version: Constants.expoConfig?.version || null,
    update_id: Updates.updateId || 'embedded',
    platform: `${Platform.OS} ${Platform.Version}`,
    device: [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || null,
    screen: lastScreen,
    extra: extra || undefined,
  };
}

async function saveForLater(report) {
  try {
    const q = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) || '[]');
    q.push(report);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-20)));
  } catch (_) { /* nothing more we can do */ }
}

export async function reportError(error, { fatal = false, extra } = {}) {
  const report = build(error, fatal, extra);
  try {
    await api.post('/errors', report, { timeout: 8000 });
  } catch (_) {
    await saveForLater(report);
  }
}

// Send anything saved from earlier crashes.
export async function flushSavedReports() {
  try {
    const q = JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) || '[]');
    if (!q.length) return;
    await api.post('/errors', { reports: q }, { timeout: 10000 });
    await AsyncStorage.removeItem(QUEUE_KEY);
  } catch (_) { /* try again next time */ }
}

let installed = false;
// Catch crashes anywhere in the app's JavaScript.
export function installCrashReporting() {
  if (installed) return;
  installed = true;
  try {
    const prev = global.ErrorUtils && global.ErrorUtils.getGlobalHandler && global.ErrorUtils.getGlobalHandler();
    if (global.ErrorUtils && global.ErrorUtils.setGlobalHandler) {
      global.ErrorUtils.setGlobalHandler((error, isFatal) => {
        // Save first: a fatal error may close the app before the network call finishes.
        if (isFatal) saveForLater(build(error, true));
        else reportError(error);
        if (prev) prev(error, isFatal);
      });
    }
  } catch (_) { /* never break the app over this */ }
  try {
    const tracker = global.HermesInternal && global.HermesInternal.enablePromiseRejectionTracker;
    if (tracker) {
      tracker({
        allRejections: true,
        onUnhandled: (id, error) => reportError(error, { extra: { kind: 'unhandled promise' } }),
      });
    }
  } catch (_) { /* optional */ }
  flushSavedReports();
}

// If a screen crashes while drawing, show a friendly message instead of a blank app.
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, key: 0 };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    reportError(error, { fatal: true, extra: { componentStack: String(info && info.componentStack || '').slice(0, 1500) } });
  }

  render() {
    if (!this.state.failed) return <React.Fragment key={this.state.key}>{this.props.children}</React.Fragment>;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#f8f9fa' }}>
        <Text style={{ fontSize: 48, marginBottom: 12 }}>😕</Text>
        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1a1a2e', textAlign: 'center' }}>
          {t('Kuch ghalat ho gaya')}
        </Text>
        <Text style={{ fontSize: 14, color: '#666', textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
          {t('Hamein is masle ki report mil gayi hai. Dobara koshish karein.')}
        </Text>
        <TouchableOpacity
          style={{ marginTop: 20, backgroundColor: '#6353f7', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 }}
          onPress={() => this.setState((s) => ({ failed: false, key: s.key + 1 }))}
        >
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>{t('Dobara koshish karein')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={{ marginTop: 12 }} onPress={() => Updates.reloadAsync().catch(() => {})}>
          <Text style={{ color: '#6353f7' }}>{t('App dobara shuru karein')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
}
