import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import * as SecureStore from 'expo-secure-store';
import { postTripLocation, updateTripStatus } from '@/services/api';
import { Trip } from '@/types/fleet';

export const ROADLEDGER_BG_LOCATION_TASK = 'roadledger-bg-location-task';
export const ROADLEDGER_DROP_GEOFENCE_TASK = 'roadledger-drop-geofence-task';

const ACTIVE_TRIP_KEY = 'roadledger_active_trip_id';

async function setStoredActiveTripId(tripId: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      if (tripId) localStorage.setItem(ACTIVE_TRIP_KEY, tripId);
      else localStorage.removeItem(ACTIVE_TRIP_KEY);
    }
    return;
  }
  if (tripId) {
    await SecureStore.setItemAsync(ACTIVE_TRIP_KEY, tripId);
  } else {
    await SecureStore.deleteItemAsync(ACTIVE_TRIP_KEY);
  }
}

async function getStoredActiveTripId(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined'
      ? localStorage.getItem(ACTIVE_TRIP_KEY)
      : null;
  }
  return SecureStore.getItemAsync(ACTIVE_TRIP_KEY);
}

// Register background location task at module scope
if (!TaskManager.isTaskDefined(ROADLEDGER_BG_LOCATION_TASK)) {
  TaskManager.defineTask(ROADLEDGER_BG_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const tripId = await getStoredActiveTripId();
    if (!tripId) return;

    const { locations } = data as { locations?: Location.LocationObject[] };
    const latest = locations?.[locations.length - 1];
    if (!latest) return;

    try {
      await postTripLocation(tripId, {
        lat: latest.coords.latitude,
        lng: latest.coords.longitude,
        accuracy: latest.coords.accuracy,
        speed: latest.coords.speed,
      });
    } catch {
      // Ignore transient network errors inside background wakeups
    }
  });
}

// Register geofencing task at module scope
if (!TaskManager.isTaskDefined(ROADLEDGER_DROP_GEOFENCE_TASK)) {
  TaskManager.defineTask(
    ROADLEDGER_DROP_GEOFENCE_TASK,
    async ({ data, error }) => {
      if (error || !data) return;
      const { eventType, region } = data as {
        eventType: Location.GeofencingEventType;
        region?: Location.LocationRegion;
      };

      if (eventType !== Location.GeofencingEventType.Enter) return;
      const tripId = region?.identifier || (await getStoredActiveTripId());
      if (!tripId) return;

      try {
        await updateTripStatus(tripId, {
          status: 'arrived_drop',
          note: 'Auto-marked arrived via drop geofence',
        });
      } catch {
        // Trip may already be marked arrived_drop by server proximity check
      }
    }
  );
}

export interface TrackingStartResult {
  foregroundGranted: boolean;
  backgroundStarted: boolean;
  geofencingStarted: boolean;
}

/**
 * Requests location permissions and upgrades tracking to background updates
 * with a foreground service notification plus optional drop-point geofence.
 */
export async function startTripTracking(
  trip: Trip
): Promise<TrackingStartResult> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return {
      foregroundGranted: false,
      backgroundStarted: false,
      geofencingStarted: false,
    };
  }

  await setStoredActiveTripId(trip.id);

  let backgroundStarted = false;
  let geofencingStarted = false;

  if (Platform.OS !== 'web') {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status === 'granted') {
      const alreadyTracking = await Location.hasStartedLocationUpdatesAsync(
        ROADLEDGER_BG_LOCATION_TASK
      );
      if (!alreadyTracking) {
        await Location.startLocationUpdatesAsync(ROADLEDGER_BG_LOCATION_TASK, {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 15000,
          distanceInterval: 25,
          deferredUpdatesInterval: 15000,
          pausesUpdatesAutomatically: false,
          foregroundService: {
            notificationTitle: `RoadLedger · ${trip.tripCode}`,
            notificationBody: `Tracking route to ${trip.to.address}`,
            notificationColor: '#059669',
          },
        });
      }
      backgroundStarted = true;

      if (
        typeof trip.to.lat === 'number' &&
        typeof trip.to.lng === 'number'
      ) {
        const alreadyGeofencing = await Location.hasStartedGeofencingAsync(
          ROADLEDGER_DROP_GEOFENCE_TASK
        );
        if (alreadyGeofencing) {
          await Location.stopGeofencingAsync(ROADLEDGER_DROP_GEOFENCE_TASK);
        }
        await Location.startGeofencingAsync(ROADLEDGER_DROP_GEOFENCE_TASK, [
          {
            identifier: trip.id,
            latitude: trip.to.lat,
            longitude: trip.to.lng,
            radius: 200,
            notifyOnEnter: true,
            notifyOnExit: false,
          },
        ]);
        geofencingStarted = true;
      }
    }
  }

  return {
    foregroundGranted: true,
    backgroundStarted,
    geofencingStarted,
  };
}

/**
 * Stops active background location updates and drop geofences.
 */
export async function stopTripTracking(): Promise<void> {
  await setStoredActiveTripId(null);
  if (Platform.OS === 'web') return;

  try {
    const tracking = await Location.hasStartedLocationUpdatesAsync(
      ROADLEDGER_BG_LOCATION_TASK
    );
    if (tracking) {
      await Location.stopLocationUpdatesAsync(ROADLEDGER_BG_LOCATION_TASK);
    }
  } catch {
    // Task not started
  }

  try {
    const geofencing = await Location.hasStartedGeofencingAsync(
      ROADLEDGER_DROP_GEOFENCE_TASK
    );
    if (geofencing) {
      await Location.stopGeofencingAsync(ROADLEDGER_DROP_GEOFENCE_TASK);
    }
  } catch {
    // Geofencing not started
  }
}

/**
 * Builds a simulator path using the planned OSRM highway waypoints when available,
 * falling back to linear interpolation between pickup and drop coordinates.
 */
export function buildSimulatorPath(trip: Trip, steps = 10): { lat: number; lng: number }[] {
  if (Array.isArray(trip.plannedPath) && trip.plannedPath.length >= 2) {
    const path = trip.plannedPath;
    let sampled: { lat: number; lng: number }[];
    if (path.length <= steps) {
      sampled = path.map((p) => ({ lat: p.lat, lng: p.lng }));
    } else {
      sampled = [];
      const stride = (path.length - 1) / (steps - 1);
      for (let i = 0; i < steps; i += 1) {
        const idx = Math.min(path.length - 1, Math.round(i * stride));
        sampled.push({ lat: path[idx].lat, lng: path[idx].lng });
      }
    }
    if (typeof trip.to.lat === 'number' && typeof trip.to.lng === 'number') {
      const last = sampled[sampled.length - 1];
      if (
        !last ||
        Math.abs(last.lat - trip.to.lat) > 0.001 ||
        Math.abs(last.lng - trip.to.lng) > 0.001
      ) {
        sampled[sampled.length - 1] = { lat: trip.to.lat, lng: trip.to.lng };
      }
    }
    return sampled;
  }

  const startLat =
    typeof trip.from.lat === 'number' ? trip.from.lat : 18.5204;
  const startLng =
    typeof trip.from.lng === 'number' ? trip.from.lng : 73.8567;
  const endLat = typeof trip.to.lat === 'number' ? trip.to.lat : 18.9499;
  const endLng = typeof trip.to.lng === 'number' ? trip.to.lng : 72.9512;

  const points: { lat: number; lng: number }[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    points.push({
      lat: Number((startLat + (endLat - startLat) * t).toFixed(6)),
      lng: Number((startLng + (endLng - startLng) * t).toFixed(6)),
    });
  }
  return points;
}
