import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';

export interface FleetMapRouteItem {
  id: string;
  label: string;
  subtitle?: string;
  color: string;
  pickupLocation?: {
    lat: number;
    lng: number;
    address?: string;
  } | null;
  currentLocation?: {
    lat: number;
    lng: number;
  } | null;
  dropLocation?: {
    lat: number;
    lng: number;
    address?: string;
  } | null;
  plannedPoints?: {
    lat: number;
    lng: number;
  }[];
  points: {
    lat: number;
    lng: number;
  }[];
}

export interface FleetMapFocusRequest {
  lat: number;
  lng: number;
  zoomDelta?: number;
  mode?: 'region' | 'center';
  nonce: number;
}

interface FleetMapProps {
  routes: FleetMapRouteItem[];
  selectedId?: string | null;
  showAllRoutes?: boolean;
  fitAllNonce?: number;
  focusRequest?: FleetMapFocusRequest | null;
  followLive?: boolean;
  onToggleFollowLive?: () => void;
  initialRegion?: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
  onSelectTrip?: (tripId: string) => void;
  showControls?: boolean;
  onToggleAllRoutes?: () => void;
  onFitAll?: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  style?: ViewStyle;
}

const DEFAULT_REGION = {
  latitude: 22.0,
  longitude: 74.5,
  latitudeDelta: 6.5,
  longitudeDelta: 6.5,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return hex;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function collectCoords(
  list: FleetMapRouteItem[]
): { latitude: number; longitude: number }[] {
  const coords: { latitude: number; longitude: number }[] = [];
  for (const r of list) {
    if (r.pickupLocation) {
      coords.push({
        latitude: r.pickupLocation.lat,
        longitude: r.pickupLocation.lng,
      });
    }
    if (r.currentLocation) {
      coords.push({
        latitude: r.currentLocation.lat,
        longitude: r.currentLocation.lng,
      });
    }
    if (r.dropLocation) {
      coords.push({
        latitude: r.dropLocation.lat,
        longitude: r.dropLocation.lng,
      });
    }
    for (const pt of r.points) {
      coords.push({ latitude: pt.lat, longitude: pt.lng });
    }
    for (const pt of r.plannedPoints || []) {
      coords.push({ latitude: pt.lat, longitude: pt.lng });
    }
  }
  return coords;
}

export function FleetMap({
  routes,
  selectedId = null,
  showAllRoutes = true,
  fitAllNonce = 0,
  focusRequest = null,
  followLive = false,
  onToggleFollowLive,
  initialRegion = DEFAULT_REGION,
  onSelectTrip,
  showControls = false,
  onToggleAllRoutes,
  onFitAll,
  expanded = false,
  onToggleExpand,
  style,
}: FleetMapProps) {
  const mapRef = useRef<MapView>(null);
  const [mapReady, setMapReady] = useState(false);

  const didInitialFitRef = useRef(false);
  const lastFitNonceRef = useRef(fitAllNonce);
  const lastFocusNonceRef = useRef(0);
  const lastSelectedRef = useRef<string | null>(selectedId);
  const lastShowAllRef = useRef<boolean>(showAllRoutes);

  const fitCoordsSafely = useCallback(
    (coords: { latitude: number; longitude: number }[]) => {
      if (!mapReady || coords.length === 0) return;

      if (coords.length === 1) {
        mapRef.current?.animateToRegion(
          {
            latitude: coords[0].latitude,
            longitude: coords[0].longitude,
            latitudeDelta: 0.14,
            longitudeDelta: 0.14,
          },
          420
        );
        return;
      }

      let minLat = coords[0].latitude;
      let maxLat = coords[0].latitude;
      let minLng = coords[0].longitude;
      let maxLng = coords[0].longitude;
      for (const c of coords) {
        if (c.latitude < minLat) minLat = c.latitude;
        if (c.latitude > maxLat) maxLat = c.latitude;
        if (c.longitude < minLng) minLng = c.longitude;
        if (c.longitude > maxLng) maxLng = c.longitude;
      }

      if (maxLat - minLat < 0.002 && maxLng - minLng < 0.002) {
        mapRef.current?.animateToRegion(
          {
            latitude: (minLat + maxLat) / 2,
            longitude: (minLng + maxLng) / 2,
            latitudeDelta: 0.05,
            longitudeDelta: 0.05,
          },
          420
        );
        return;
      }

      mapRef.current?.fitToCoordinates(coords, {
        edgePadding: { top: 56, right: 48, bottom: 48, left: 48 },
        animated: true,
      });
    },
    [mapReady]
  );

  // Explicit camera focus requests (card tap or live truck follow)
  useEffect(() => {
    if (!mapReady || !focusRequest) return;
    if (focusRequest.nonce === lastFocusNonceRef.current) return;

    lastFocusNonceRef.current = focusRequest.nonce;

    if (focusRequest.mode === 'center') {
      mapRef.current?.animateCamera(
        {
          center: {
            latitude: focusRequest.lat,
            longitude: focusRequest.lng,
          },
        },
        { duration: 450 }
      );
      return;
    }

    const delta = focusRequest.zoomDelta ?? 0.2;
    mapRef.current?.animateToRegion(
      {
        latitude: focusRequest.lat,
        longitude: focusRequest.lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      },
      450
    );
  }, [mapReady, focusRequest]);

  // Fit map when MapView becomes ready, Fit All is tapped, selection changes, or All/Selected toggles
  useEffect(() => {
    if (!mapReady || routes.length === 0) return;

    const fitAllPressed = fitAllNonce !== lastFitNonceRef.current;
    const modeChanged = showAllRoutes !== lastShowAllRef.current;
    const selectionChanged = selectedId !== lastSelectedRef.current;
    const needsInitialFit = !didInitialFitRef.current;

    if (!fitAllPressed && !modeChanged && !selectionChanged && !needsInitialFit) {
      return;
    }

    lastFitNonceRef.current = fitAllNonce;
    lastShowAllRef.current = showAllRoutes;
    lastSelectedRef.current = selectedId;
    didInitialFitRef.current = true;

    const targetRoutes =
      fitAllPressed || showAllRoutes || !selectedId
        ? routes
        : routes.filter((r) => r.id === selectedId);

    const coords = collectCoords(targetRoutes.length > 0 ? targetRoutes : routes);
    fitCoordsSafely(coords);
  }, [mapReady, routes, fitAllNonce, showAllRoutes, selectedId, fitCoordsSafely]);

  return (
    <View style={[styles.wrap, style]}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={initialRegion}
        userInterfaceStyle="light"
        onMapReady={() => setMapReady(true)}
      >
        {routes.map((r) => {
          const isSelected = r.id === selectedId;
          if (!showAllRoutes && !isSelected) return null;
          const planned =
            r.plannedPoints && r.plannedPoints.length >= 2
              ? r.plannedPoints
              : r.points.length < 2 && r.pickupLocation && r.dropLocation
                ? [
                    { lat: r.pickupLocation.lat, lng: r.pickupLocation.lng },
                    { lat: r.dropLocation.lat, lng: r.dropLocation.lng },
                  ]
                : [];
          if (planned.length < 2) return null;

          return (
            <Polyline
              key={`planned-${r.id}`}
              coordinates={planned.map((p) => ({
                latitude: p.lat,
                longitude: p.lng,
              }))}
              strokeColor={hexToRgba(r.color, isSelected ? 0.45 : 0.25)}
              strokeWidth={3}
              zIndex={0}
            />
          );
        })}

        {routes.map((r) => {
          const isSelected = r.id === selectedId;
          if (!showAllRoutes && !isSelected) return null;
          if (r.points.length < 2) return null;

          const strokeColor =
            isSelected || !selectedId
              ? r.color
              : hexToRgba(r.color, 0.65);

          return (
            <Polyline
              key={`poly-${r.id}`}
              coordinates={r.points.map((p) => ({
                latitude: p.lat,
                longitude: p.lng,
              }))}
              strokeColor={strokeColor}
              strokeWidth={isSelected ? 5 : 3}
              zIndex={isSelected ? 2 : 1}
            />
          );
        })}

        {routes.map((r) => {
          const isSelected = r.id === selectedId;
          if (!showAllRoutes && !isSelected) return null;
          if (!r.pickupLocation) return null;

          return (
            <Marker
              key={`pickup-${r.id}`}
              coordinate={{
                latitude: r.pickupLocation.lat,
                longitude: r.pickupLocation.lng,
              }}
              title="Pickup"
              description={r.pickupLocation.address}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View
                collapsable={false}
                style={[styles.pickupPin, { borderColor: r.color }]}
              >
                <View
                  style={[styles.pickupDot, { backgroundColor: r.color }]}
                />
              </View>
            </Marker>
          );
        })}

        {routes.map((r) => {
          const isSelected = r.id === selectedId;
          if (!showAllRoutes && !isSelected) return null;
          if (!r.dropLocation) return null;

          return (
            <Marker
              key={`drop-${r.id}`}
              coordinate={{
                latitude: r.dropLocation.lat,
                longitude: r.dropLocation.lng,
              }}
              title="Drop"
              description={r.dropLocation.address}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View
                collapsable={false}
                style={[styles.dropPin, { borderColor: r.color }]}
              >
                <Ionicons name="flag" size={12} color={r.color} />
              </View>
            </Marker>
          );
        })}

        {routes.map((r) => {
          if (!r.currentLocation) return null;
          const isSelected = r.id === selectedId;

          return (
            <Marker
              key={`truck-${r.id}`}
              coordinate={{
                latitude: r.currentLocation.lat,
                longitude: r.currentLocation.lng,
              }}
              title={r.label}
              description={r.subtitle}
              onPress={() => onSelectTrip?.(r.id)}
              zIndex={isSelected ? 10 : 5}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View
                collapsable={false}
                style={[
                  styles.truckPin,
                  { backgroundColor: r.color },
                  isSelected && styles.truckPinSelected,
                ]}
              >
                <Ionicons name="bus" size={12} color="#FFFFFF" />
                <Text style={styles.truckPinText}>{r.label}</Text>
              </View>
            </Marker>
          );
        })}
      </MapView>

      {showControls ? (
        <View style={styles.mapControls}>
          {onToggleFollowLive ? (
            <Pressable
              style={[styles.mapChip, followLive && styles.mapChipFollow]}
              onPress={onToggleFollowLive}
            >
              <Ionicons
                name={followLive ? 'locate' : 'locate-outline'}
                size={13}
                color={followLive ? '#FFFFFF' : '#0F172A'}
              />
              <Text
                style={[
                  styles.mapChipText,
                  followLive && styles.mapChipTextActive,
                ]}
              >
                Follow
              </Text>
            </Pressable>
          ) : null}

          {onToggleAllRoutes ? (
            <Pressable
              style={[styles.mapChip, showAllRoutes && styles.mapChipActive]}
              onPress={onToggleAllRoutes}
            >
              <Ionicons
                name="git-branch-outline"
                size={13}
                color={showAllRoutes ? '#FFFFFF' : '#0F172A'}
              />
              <Text
                style={[
                  styles.mapChipText,
                  showAllRoutes && styles.mapChipTextActive,
                ]}
              >
                {showAllRoutes ? 'All' : 'Selected'}
              </Text>
            </Pressable>
          ) : null}

          {onFitAll ? (
            <Pressable style={styles.mapChip} onPress={onFitAll}>
              <Ionicons name="scan-outline" size={13} color="#0F172A" />
              <Text style={styles.mapChipText}>Fit</Text>
            </Pressable>
          ) : null}

          {onToggleExpand ? (
            <Pressable style={styles.mapChip} onPress={onToggleExpand}>
              <Ionicons
                name={expanded ? 'contract-outline' : 'expand-outline'}
                size={14}
                color="#0F172A"
              />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, position: 'relative', backgroundColor: '#E2E8F0' },
  map: { flex: 1 },
  mapControls: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
  },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  mapChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  mapChipFollow: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  mapChipText: { fontSize: 11, fontWeight: '700', color: '#0F172A' },
  mapChipTextActive: { color: '#FFFFFF' },
  truckPin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  truckPinSelected: {
    borderWidth: 2.5,
    borderColor: '#0F172A',
  },
  truckPinText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  pickupPin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickupDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dropPin: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
