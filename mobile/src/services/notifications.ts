import { Platform } from 'react-native';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { savePushToken } from '@/services/api';

type NotificationsModule = typeof import('expo-notifications');

let cachedModule: NotificationsModule | null = null;
let loadAttempted = false;

async function getNotificationsModule(): Promise<NotificationsModule | null> {
  if (Platform.OS === 'web') return null;
  if (loadAttempted) return cachedModule;
  loadAttempted = true;

  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    cachedModule = Notifications;
    return Notifications;
  } catch {
    // Graceful no-op when native modules like ExpoApplication aren't available (e.g. Expo Go mismatch)
    cachedModule = null;
    return null;
  }
}

/**
 * Requests push permissions, retrieves the Expo push token on physical devices,
 * and saves it to the backend user document.
 */
export async function registerPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) {
    return null;
  }

  try {
    const Notifications = await getNotificationsModule();
    if (!Notifications) return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('roadledger-default', {
        name: 'RoadLedger Alerts',
        importance: Notifications.AndroidImportance.MAX,
      });
    }

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      Constants.easConfig?.projectId;

    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    const token = tokenRes.data;
    if (token) {
      await savePushToken(token);
    }
    return token || null;
  } catch {
    return null;
  }
}

/**
 * Safely subscribes to notification taps containing a `tripId` payload.
 */
export function subscribeToNotificationTap(
  onTripId: (tripId: string) => void
): () => void {
  let cancelled = false;
  let removeSub: (() => void) | null = null;

  getNotificationsModule().then((Notifications) => {
    if (cancelled || !Notifications) return;
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const tripId = response.notification.request.content.data?.tripId;
        if (typeof tripId === 'string') {
          onTripId(tripId);
        }
      }
    );
    removeSub = () => sub.remove();
  });

  return () => {
    cancelled = true;
    removeSub?.();
  };
}
