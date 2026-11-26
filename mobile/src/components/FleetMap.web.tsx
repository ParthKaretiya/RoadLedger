import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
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

/**
 * Web-safe FleetMap implementation (avoids importing react-native-maps on web/SSR).
 */
export function FleetMap({
  routes,
  selectedId = null,
  showAllRoutes = true,
  followLive = false,
  onToggleFollowLive,
  onSelectTrip,
  showControls = false,
  onToggleAllRoutes,
  onFitAll,
  expanded = false,
  onToggleExpand,
  style,
}: FleetMapProps) {
  return (
    <View style={[styles.container, style]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="map-outline" size={16} color="#1D4ED8" />
          <Text style={styles.title}>
            Live Fleet Coordinates (Native Map on iOS/Android)
          </Text>
        </View>
        {showControls ? (
          <View style={styles.controls}>
            {onToggleFollowLive ? (
              <Pressable
                style={[styles.chip, followLive && styles.chipFollow]}
                onPress={onToggleFollowLive}
              >
                <Text
                  style={[styles.chipText, followLive && styles.chipTextLight]}
                >
                  Follow
                </Text>
              </Pressable>
            ) : null}
            {onToggleAllRoutes ? (
              <Pressable style={styles.chip} onPress={onToggleAllRoutes}>
                <Text style={styles.chipText}>
                  {showAllRoutes ? 'All' : 'Selected'}
                </Text>
              </Pressable>
            ) : null}
            {onFitAll ? (
              <Pressable style={styles.chip} onPress={onFitAll}>
                <Text style={styles.chipText}>Fit</Text>
              </Pressable>
            ) : null}
            {onToggleExpand ? (
              <Pressable style={styles.chip} onPress={onToggleExpand}>
                <Text style={styles.chipText}>{expanded ? '−' : '+'}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {routes.length === 0 ? (
        <Text style={styles.emptyText}>No active GPS coordinates yet.</Text>
      ) : (
        <View style={styles.pills}>
          {routes.map((r) => {
            const isSelected = r.id === selectedId;
            return (
              <Pressable
                key={r.id}
                style={[
                  styles.pill,
                  { borderColor: r.color },
                  isSelected && styles.pillSelected,
                ]}
                onPress={() => onSelectTrip?.(r.id)}
              >
                <View style={[styles.dot, { backgroundColor: r.color }]} />
                <Text style={styles.pillText}>
                  {r.label}
                  {r.currentLocation
                    ? ` (${r.currentLocation.lat.toFixed(3)}, ${r.currentLocation.lng.toFixed(3)})`
                    : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E2E8F0',
    padding: 12,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  title: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  controls: { flexDirection: 'row', gap: 6 },
  chip: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipFollow: {
    backgroundColor: '#059669',
    borderColor: '#059669',
  },
  chipText: { fontSize: 11, fontWeight: '700', color: '#0F172A' },
  chipTextLight: { color: '#FFFFFF' },
  emptyText: { fontSize: 12, color: '#475569' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  pillSelected: { backgroundColor: '#EFF6FF' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontSize: 11, fontWeight: '700', color: '#0F172A' },
});
