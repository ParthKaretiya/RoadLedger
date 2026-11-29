import { useCallback, useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import '@/services/locationTracking';
import {
  registerPushNotifications,
  subscribeToNotificationTap,
} from '@/services/notifications';
import { AuthProvider } from '@/context/AuthContext';
import { useAuth } from '@/hooks/useAuth';
import { RoadLedgerSplash } from '@/components/RoadLedgerSplash';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [splashAnimDone, setSplashAnimDone] = useState(false);

  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    registerPushNotifications();
  }, [userId]);

  useEffect(() => {
    if (!user) return;
    return subscribeToNotificationTap((tripId) => {
      router.push(`/trip/${tripId}`);
    });
  }, [user, router]);

  useEffect(() => {
    if (isLoading || !splashAnimDone) return;

    const topGroup = segments[0];

    if (!user) {
      if (topGroup !== '(auth)') {
        router.replace('/(auth)/login');
      }
      return;
    }

    if (topGroup === 'trip') {
      return;
    }

    if (user.role === 'admin' && topGroup !== '(admin)') {
      router.replace('/(admin)/dashboard');
    } else if (user.role === 'driver' && topGroup !== '(driver)') {
      router.replace('/(driver)/my-trip');
    }
  }, [user, isLoading, splashAnimDone, segments, router]);

  const handleSplashReady = useCallback(() => {
    setSplashAnimDone(true);
  }, []);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="(driver)" />
        <Stack.Screen
          name="trip/[id]"
          options={{
            headerShown: true,
            title: 'Trip File',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { fontWeight: '700', color: '#0F172A' },
          }}
        />
      </Stack>

      {isLoading || !splashAnimDone ? (
        <RoadLedgerSplash onReady={handleSplashReady} />
      ) : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}
