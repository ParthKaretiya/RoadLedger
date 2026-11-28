import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  fetchActiveTrips,
  fetchAlerts,
  resolveAlert,
} from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { usePolling } from '@/hooks/usePolling';
import { ActiveTripSummary, FleetAlert } from '@/types/fleet';
import { TripStatusBadge } from '@/components/TripStatusBadge';
import {
  FleetMap,
  FleetMapFocusRequest,
  FleetMapRouteItem,
} from '@/components/FleetMap';

const ROUTE_COLORS = [
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#E11D48',
  '#0891B2',
];

export default function AdminDashboardScreen() {
  const { signOut } = useAuth();
  const router = useRouter();

  const [trips, setTrips] = useState<ActiveTripSummary[]>([]);
  const [alerts, setAlerts] = useState<FleetAlert[]>([]);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [followLive, setFollowLive] = useState(true);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [fitAllNonce, setFitAllNonce] = useState(0);
  const [focusRequest, setFocusRequest] =
    useState<FleetMapFocusRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const selectedTripIdRef = useRef<string | null>(null);
  const followLiveRef = useRef(true);
  const prevStatusMapRef = useRef<Map<string, string>>(new Map());
  const prevLiveAtMapRef = useRef<Map<string, string | null>>(new Map());

  useEffect(() => {
    selectedTripIdRef.current = selectedTripId;
  }, [selectedTripId]);

  useEffect(() => {
    followLiveRef.current = followLive;
  }, [followLive]);

  const loadDashboard = useCallback(async () => {
    try {
      const [active, alertData] = await Promise.all([
        fetchActiveTrips(true),
        fetchAlerts(),
      ]);

      // Detect newly started or newly created trips and new live GPS updates
      const hadHistory = prevStatusMapRef.current.size > 0;
      const newlyStarted = hadHistory
        ? active.find((t) => {
            const prevStatus = prevStatusMapRef.current.get(t.id);
            return (
              t.status === 'in_progress' &&
              prevStatus !== undefined &&
              prevStatus !== 'in_progress'
            );
          })
        : undefined;
      const newlyCreated = hadHistory
        ? active.find((t) => !prevStatusMapRef.current.has(t.id))
        : undefined;

      const currentSelected =
        newlyStarted?.id ??
        newlyCreated?.id ??
        (selectedTripIdRef.current &&
        active.some((t) => t.id === selectedTripIdRef.current)
          ? selectedTripIdRef.current
          : active[0]?.id ?? null);

      const targetTrip = active.find((t) => t.id === currentSelected);
      const targetLiveAt = targetTrip?.currentLocation?.updatedAt ?? null;
      const prevLiveAt = currentSelected
        ? prevLiveAtMapRef.current.get(currentSelected) ?? null
        : null;

      if (
        targetTrip &&
        (newlyStarted?.id === targetTrip.id ||
          (hadHistory &&
            followLiveRef.current &&
            targetLiveAt &&
            targetLiveAt !== prevLiveAt))
      ) {
        const lat = targetTrip.currentLocation?.lat ?? targetTrip.from.lat;
        const lng = targetTrip.currentLocation?.lng ?? targetTrip.from.lng;
        if (typeof lat === 'number' && typeof lng === 'number') {
          setFocusRequest((prev) => ({
            lat,
            lng,
            mode: newlyStarted?.id === targetTrip.id ? 'region' : 'center',
            zoomDelta: 0.18,
            nonce: (prev?.nonce ?? 0) + 1,
          }));
        }
      }

      const nextStatusMap = new Map<string, string>();
      const nextLiveMap = new Map<string, string | null>();
      for (const t of active) {
        nextStatusMap.set(t.id, t.status);
        nextLiveMap.set(t.id, t.currentLocation?.updatedAt ?? null);
      }
      prevStatusMapRef.current = nextStatusMap;
      prevLiveAtMapRef.current = nextLiveMap;

      setTrips(active);
      setAlerts(alertData.alerts);
      setUnresolvedCount(alertData.unresolvedCount);
      setLastUpdated(new Date().toLocaleTimeString());
      setSelectedTripId(currentSelected);
    } catch {
      // Keep previous state on transient polling errors
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll active fleet (with batched route breadcrumbs) + alerts every 5 seconds
  usePolling(loadDashboard, 5000, true);

  const mapRoutes = useMemo<FleetMapRouteItem[]>(() => {
    return trips.map((t, index) => {
      const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
      const hasLive =
        typeof t.currentLocation?.lat === 'number' &&
        typeof t.currentLocation?.lng === 'number';
      const lat = hasLive ? t.currentLocation!.lat! : t.from.lat;
      const lng = hasLive ? t.currentLocation!.lng! : t.from.lng;

      return {
        id: t.id,
        label: t.vehicle?.number || t.tripCode,
        subtitle: `${t.tripCode} · ${t.driver?.name || 'Driver'} · ${t.distanceKm.toFixed(2)} km`,
        color,
        pickupLocation:
          typeof t.from.lat === 'number' && typeof t.from.lng === 'number'
            ? { lat: t.from.lat, lng: t.from.lng, address: t.from.address }
            : null,
        currentLocation:
          typeof lat === 'number' && typeof lng === 'number'
            ? { lat, lng }
            : null,
        dropLocation:
          typeof t.to.lat === 'number' && typeof t.to.lng === 'number'
            ? { lat: t.to.lat, lng: t.to.lng, address: t.to.address }
            : null,
        plannedPoints: t.plannedPath || [],
        points: (t.routePoints || []).map((p) => ({ lat: p.lat, lng: p.lng })),
      };
    });
  }, [trips]);

  const focusTripOnMap = (trip: ActiveTripSummary) => {
    const alreadySelected = selectedTripId === trip.id;
    setSelectedTripId(trip.id);

    if (alreadySelected || showAllRoutes) {
      const lat = trip.currentLocation?.lat ?? trip.from.lat;
      const lng = trip.currentLocation?.lng ?? trip.from.lng;
      if (typeof lat === 'number' && typeof lng === 'number') {
        setFocusRequest((prev) => ({
          lat,
          lng,
          mode: 'region',
          zoomDelta: 0.22,
          nonce: (prev?.nonce ?? 0) + 1,
        }));
      }
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      const updated = await resolveAlert(alertId);
      setAlerts((prev) =>
        prev.map((a) => (a.id === updated.id ? updated : a))
      );
      setUnresolvedCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore transient error
    }
  };

  const inProgressCount = trips.filter(
    (t) => t.status === 'in_progress'
  ).length;

  return (
    <View style={styles.container}>
      <View style={styles.summaryBar}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNum}>{trips.length}</Text>
          <Text style={styles.summaryLabel}>Active</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryNum, { color: '#059669' }]}>
            {inProgressCount}
          </Text>
          <Text style={styles.summaryLabel}>On Road</Text>
        </View>

        <Pressable
          style={styles.bellBtn}
          onPress={() => setAlertsOpen(true)}
        >
          <Ionicons
            name="notifications-outline"
            size={22}
            color={unresolvedCount > 0 ? '#DC2626' : '#334155'}
          />
          {unresolvedCount > 0 ? (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>
                {unresolvedCount > 9 ? '9+' : unresolvedCount}
              </Text>
            </View>
          ) : null}
        </Pressable>

        <View style={styles.summaryMeta}>
          <Text style={styles.pollText}>
            {lastUpdated ? `Synced ${lastUpdated}` : 'Polling 5s...'}
          </Text>
          <Pressable style={styles.signOutBtn} onPress={signOut}>
            <Ionicons name="log-out-outline" size={16} color="#DC2626" />
            <Text style={styles.signOutText}>Sign Out</Text>
          </Pressable>
        </View>
      </View>

      {unresolvedCount > 0 ? (
        <Pressable
          style={styles.alertBanner}
          onPress={() => setAlertsOpen(true)}
        >
          <Ionicons name="warning" size={16} color="#991B1B" />
          <Text style={styles.alertBannerText} numberOfLines={1}>
            {unresolvedCount} unresolved{' '}
            {unresolvedCount === 1 ? 'alert' : 'alerts'} — tap to review
          </Text>
          <Ionicons name="chevron-forward" size={16} color="#991B1B" />
        </Pressable>
      ) : null}

      <View style={[styles.mapWrap, mapExpanded && styles.mapWrapExpanded]}>
        <FleetMap
          routes={mapRoutes}
          selectedId={selectedTripId}
          showAllRoutes={showAllRoutes}
          fitAllNonce={fitAllNonce}
          focusRequest={focusRequest}
          followLive={followLive}
          onToggleFollowLive={() => setFollowLive((prev) => !prev)}
          onSelectTrip={(id) => setSelectedTripId(id)}
          showControls
          onToggleAllRoutes={() => setShowAllRoutes((prev) => !prev)}
          onFitAll={() => setFitAllNonce((n) => n + 1)}
          expanded={mapExpanded}
          onToggleExpand={() => setMapExpanded((prev) => !prev)}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(item) => item.id}
          contentContainerStyle={
            trips.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No active trips</Text>
              <Text style={styles.emptySubtitle}>
                Assign a trip from the Trips tab to track it live on the fleet
                map.
              </Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const isSelected = item.id === selectedTripId;
            const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
            return (
              <Pressable
                style={[styles.card, isSelected && styles.cardSelected]}
                onPress={() => focusTripOnMap(item)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.codeWithDot}>
                    <View
                      style={[styles.routeDot, { backgroundColor: color }]}
                    />
                    <Text style={styles.tripCode}>
                      {item.tripCode} · {item.vehicle?.number || '—'}
                    </Text>
                  </View>
                  <View style={styles.badgeGroup}>
                    {item.status === 'in_progress' ? (
                      item.currentLocation?.updatedAt ? (
                        <View style={styles.livePill}>
                          <View style={styles.liveDot} />
                          <Text style={styles.livePillText}>
                            LIVE ·{' '}
                            {new Date(
                              item.currentLocation.updatedAt
                            ).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.awaitingPill}>
                          <Text style={styles.awaitingPillText}>
                            Awaiting GPS
                          </Text>
                        </View>
                      )
                    ) : null}
                    <TripStatusBadge status={item.status} />
                  </View>
                </View>

                <Text style={styles.routeText} numberOfLines={1}>
                  {item.from.address} → {item.to.address}
                </Text>

                <View style={styles.cardBottom}>
                  <Text style={styles.driverText}>
                    {item.driver?.name || 'Driver'} ·{' '}
                    {item.distanceKm.toFixed(2)} km
                    {item.routePoints?.length
                      ? ` · ${item.routePoints.length} pts`
                      : ''}
                  </Text>
                  <Pressable onPress={() => router.push(`/trip/${item.id}`)}>
                    <Text style={styles.openLink}>Open File →</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Alerts Feed Modal */}
      <Modal
        visible={alertsOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAlertsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Fleet Fraud & Mileage Alerts</Text>
              <Pressable onPress={() => setAlertsOpen(false)}>
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>

            <FlatList
              data={alerts}
              keyExtractor={(a) => a.id}
              contentContainerStyle={styles.alertsList}
              ListEmptyComponent={
                <Text style={styles.emptySubtitle}>
                  No alerts raised yet. All trips look clean.
                </Text>
              }
              renderItem={({ item }) => (
                <View
                  style={[
                    styles.alertCard,
                    item.resolved && styles.alertResolved,
                  ]}
                >
                  <View style={styles.cardTop}>
                    <Text
                      style={[
                        styles.alertTitle,
                        item.severity === 'critical' && { color: '#991B1B' },
                      ]}
                    >
                      {item.title}
                    </Text>
                    {item.resolved ? (
                      <Text style={styles.resolvedTag}>Resolved</Text>
                    ) : null}
                  </View>

                  <Text style={styles.alertMsg}>{item.message}</Text>
                  <Text style={styles.alertTime}>
                    {item.driver?.name || ''}
                    {item.vehicle?.number ? ` · ${item.vehicle.number}` : ''} ·{' '}
                    {new Date(item.createdAt).toLocaleString()}
                  </Text>

                  <View style={styles.alertActions}>
                    {item.trip?.id ? (
                      <Pressable
                        onPress={() => {
                          setAlertsOpen(false);
                          router.push(`/trip/${item.trip!.id}`);
                        }}
                      >
                        <Text style={styles.openLink}>View Trip →</Text>
                      </Pressable>
                    ) : null}
                    {!item.resolved ? (
                      <Pressable
                        style={styles.resolveBtn}
                        onPress={() => handleResolveAlert(item.id)}
                      >
                        <Text style={styles.resolveText}>Mark Resolved</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  summaryItem: { alignItems: 'center' },
  summaryNum: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  summaryLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  bellBtn: {
    position: 'relative',
    padding: 6,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  summaryMeta: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 4,
  },
  pollText: { fontSize: 11, color: '#64748B' },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  signOutText: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#FECACA',
  },
  alertBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  mapWrap: { height: 260, backgroundColor: '#E2E8F0' },
  mapWrapExpanded: { height: 430 },
  listContent: { padding: 14, gap: 10 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyBox: { alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardSelected: { borderColor: '#1D4ED8', backgroundColor: '#F8FAFF' },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codeWithDot: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#059669',
  },
  livePillText: { fontSize: 10, fontWeight: '700', color: '#047857' },
  awaitingPill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  awaitingPillText: { fontSize: 10, fontWeight: '700', color: '#92400E' },
  routeDot: { width: 10, height: 10, borderRadius: 5 },
  tripCode: { fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
  routeText: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  cardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  driverText: { fontSize: 12, color: '#475569' },
  openLink: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '82%',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  alertsList: { gap: 10, paddingBottom: 16 },
  alertCard: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  alertResolved: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    opacity: 0.75,
  },
  alertTitle: { fontSize: 14, fontWeight: '700', color: '#92400E', flex: 1 },
  resolvedTag: { fontSize: 11, fontWeight: '700', color: '#059669' },
  alertMsg: { fontSize: 13, color: '#334155' },
  alertTime: { fontSize: 11, color: '#64748B' },
  alertActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  resolveBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  resolveText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
});
