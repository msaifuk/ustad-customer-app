import React, { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { createStackNavigator } from '@react-navigation/stack';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangGate } from './utils/i18n';
import { installCrashReporting, ErrorBoundary, setCurrentScreen } from './utils/crash';

// Report crashes to our server (and send any saved from last time).
installCrashReporting();

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import HomeScreen from './screens/HomeScreen';
import CategoryScreen from './screens/CategoryScreen';
import BookServiceScreen from './screens/BookServiceScreen';
import MyBookingsScreen from './screens/MyBookingsScreen';
import RateWorkerScreen from './screens/RateWorkerScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import AccountScreen from './screens/AccountScreen';
import BookingDetailScreen from './screens/BookingDetailScreen';
import ChatScreen from './screens/ChatScreen';
import InviteScreen from './screens/InviteScreen';

const Stack = createStackNavigator();

function AppNavigator() {
  // The app draws behind Android's bottom bar (edge-to-edge); keep every
  // screen above it so the last buttons can be tapped.
  const insets = useContext(SafeAreaInsetsContext);
  const bottom = insets ? insets.bottom : 0;

  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#6353f7" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false, cardStyle: { paddingBottom: bottom, backgroundColor: '#ffffff' } }}
      screenListeners={{
        state: (e) => {
          const st = e.data && e.data.state;
          if (st && st.routes) setCurrentScreen(st.routes[st.index].name);
        },
      }}
    >
      {user ? (
        <>
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Category" component={CategoryScreen} />
          <Stack.Screen name="BookService" component={BookServiceScreen} />
          <Stack.Screen name="MyBookings" component={MyBookingsScreen} />
          <Stack.Screen name="BookingDetail" component={BookingDetailScreen} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Invite" component={InviteScreen} />
          <Stack.Screen name="RateWorker" component={RateWorkerScreen} />
          <Stack.Screen name="Account" component={AccountScreen} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function RootLayout() {
  return (
    <LangGate>
      <ErrorBoundary>
        <AuthProvider>
          <AppNavigator />
        </AuthProvider>
      </ErrorBoundary>
    </LangGate>
  );
}