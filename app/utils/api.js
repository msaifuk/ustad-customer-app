import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getLang } from './i18n';

// The phone apps always use the live server. Only the browser build used by the
// automated screen tests (e2e/) may point somewhere else, via EXPO_PUBLIC_API_URL.
const LIVE = 'https://ustad-backend-production-eba9.up.railway.app/api';
export const BASE_URL = (Platform.OS === 'web' && process.env.EXPO_PUBLIC_API_URL) || LIVE;

const api = axios.create({
  baseURL: BASE_URL,
  // Generous wait: many users are on slow mobile data.
  timeout: 25000,
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // Server messages and push notifications in the user's language.
  config.headers['X-Lang'] = getLang();
  return config;
});

// AuthContext registers a function here that logs the user out.
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

// If the server says our saved login is no longer valid (expired, or the
// server secret changed), log out so the user lands on the login screen.
// Login/register calls are ignored: a wrong password is not an expired session.
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    // No answer at all (slow or dropped connection): retry a read once.
    // Only GET is retried, so a booking or payment is never sent twice.
    if (!error.response && config && (config.method || 'get').toLowerCase() === 'get' && !config._retried) {
      config._retried = true;
      await new Promise((r) => setTimeout(r, 1500));
      return api(config);
    }
    const url = error.config?.url || '';
    // Logout's own push-unregister call must not trigger a second "session expired".
    const isAuthCall = url.includes('/auth/') || url.includes('/push/unregister');
    if (error.response?.status === 401 && !isAuthCall && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(error);
  }
);

export default api;
