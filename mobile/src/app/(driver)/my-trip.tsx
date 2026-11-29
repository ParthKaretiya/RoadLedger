import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import {
  fetchMyTrips,
  postTripLocation,
  updateTripStatus,
} from '@/services/api';
import {
  buildSimulatorPath,
  startTripTracking,
  stopTripTracking,
} from '@/services/locationTracking';
import { Trip, TripStatus } from '@/types/fleet';
import { TripStatusBadge } from '@/components/TripStatusBadge';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';
import { AddExpenseModal } from '@/components/AddExpenseModal';

type CameraPurpose = 'condition' | 'pod' | null;

export default function DriverMyTripScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const [cameraPurpose, setCameraPurpose] = useState<CameraPurpose>(null);
  const [conditionPhotos, setConditionPhotos] = useState<string[]>([]);
  const [acceptModalTrip, setAcceptModalTrip] = useState<Trip | null>(null);

  const [rejectTrip, setRejectTrip] = useState<Trip | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);

  const [trackingNote, setTrackingNote] = useState<string | null>(null);
  const [simulatorOn, setSimulatorOn] = useState(false);
  const [simIndex, setSimIndex] = useState(0);
  const simPathRef = useRef<{ lat: number; lng: number }[]>([]);

  const loadTrips = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    if (mode === 'refresh') setRefreshing(true);
    else if (mode === 'initial') setLoading(true);
    try {
      const list = await fetchMyTrips();
      setTrips(list);
    } catch (err: any) {
      if (mode !== 'silent') {
        Alert.alert(
          'Error',
          err?.response?.data?.error || 'Could not load your trips'
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const hasTripsRef = useRef(false);
  useEffect(() => {
    hasTripsRef.current = trips.length > 0;
  }, [trips.length]);

  useFocusEffect(
    useCallback(() => {
      loadTrips(hasTripsRef.current ? 'silent' : 'initial');
    }, [loadTrips])
  );

  const activeTrip =
    trips.find((t) =>
      ['assigned', 'accepted', 'in_progress', 'arrived_drop'].includes(t.status)
    ) || null;
  const activeTripId = activeTrip?.id ?? null;
  const activeTripStatus = activeTrip?.status ?? null;

  const activeTripRef = useRef<Trip | null>(null);
  const simulatorOnRef = useRef(false);
  useEffect(() => {
    activeTripRef.current = activeTrip;
  }, [activeTrip]);
  useEffect(() => {
    simulatorOnRef.current = simulatorOn;
  }, [simulatorOn]);

  const otherTrips = trips.filter((t) => t.id !== activeTripId);

  // Foreground watch + 15s heartbeat + background upgrade while trip is in_progress
  useEffect(() => {
    const tripSnapshot = activeTripRef.current;
    if (!activeTripId || activeTripStatus !== 'in_progress' || !tripSnapshot) {
      stopTripTracking();
      return;
    }

    if (simulatorOn) {
      stopTripTracking();
      return;
    }

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let watchSub: Location.LocationSubscription | null = null;
    let sending = false;

    const pushCoords = async (
      coords: Location.LocationObjectCoords,
      forcePoint = false
    ) => {
      if (cancelled || simulatorOnRef.current || sending) return;
      sending = true;
      try {
        const res = await postTripLocation(activeTripId, {
          lat: coords.latitude,
          lng: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          forcePoint,
        });
        if (cancelled) return;
        setTrips((prev) =>
          prev.map((t) =>
            t.id === activeTripId
              ? {
                  ...t,
                  distanceKm: res.distanceKm,
                  currentLocation: res.currentLocation,
                  status: res.status,
                }
              : t
          )
        );
        if (res.ignoredTeleport) {
          setTrackingNote(
            'GPS >50km from seeded route — toggle Demo Simulator to test movement'
          );
        } else {
          setTrackingNote(
            `Live GPS shared at ${new Date().toLocaleTimeString()}`
          );
        }
      } catch {
        // Ignore transient GPS/network errors
      } finally {
        sending = false;
      }
    };

    const sendGpsFix = async (forcePoint = false) => {
      if (cancelled || simulatorOnRef.current) return;
      try {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        await pushCoords(pos.coords, forcePoint);
      } catch {
        // Ignore transient GPS/network errors
      }
    };

    const setupTracking = async () => {
      const result = await startTripTracking(tripSnapshot);
      if (cancelled) return;

      if (!result.foregroundGranted) {
        setTrackingNote(
          'Location permission denied — use Demo Simulator to stream location.'
        );
        return;
      }

      setTrackingNote(
        result.backgroundStarted
          ? 'Background GPS & drop geofence active'
          : 'Live GPS active (getting fix...)'
      );

      // Push last known fix right away for instant Admin visibility, then fresh fix + live watch
      const lastKnown = await Location.getLastKnownPositionAsync().catch(
        () => null
      );
      if (lastKnown && !cancelled) {
        await pushCoords(lastKnown.coords, true);
      } else {
        await sendGpsFix(true);
      }

      if (cancelled) return;

      try {
        watchSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          (pos) => {
            pushCoords(pos.coords, false);
          }
        );
      } catch {
        // Fallback to interval polling below if watch fails
      }

      intervalId = setInterval(() => sendGpsFix(false), 15000);
    };

    setupTracking();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (watchSub) watchSub.remove();
    };
  }, [activeTripId, activeTripStatus, simulatorOn]);

  // Route simulator timer (feeds simulated coordinates every 3s for desk demos)
  useEffect(() => {
    const tripSnapshot = activeTripRef.current;
    if (
      !simulatorOn ||
      !activeTripId ||
      activeTripStatus !== 'in_progress' ||
      !tripSnapshot
    ) {
      return;
    }

    if (simPathRef.current.length === 0) {
      simPathRef.current = buildSimulatorPath(tripSnapshot, 10);
      setSimIndex(0);
    }

    const timer = setInterval(() => {
      const path = simPathRef.current;
      setSimIndex((prevIdx) => {
        if (prevIdx >= path.length) {
          setSimulatorOn(false);
          return prevIdx;
        }

        const point = path[prevIdx];
        postTripLocation(activeTripId, {
          lat: point.lat,
          lng: point.lng,
          accuracy: 8,
          speed: 16,
          forcePoint: true,
          isSimulated: true,
          resetSimulation: prevIdx === 0,
        })
          .then((res) => {
            setTrips((prev) =>
              prev.map((t) =>
                t.id === activeTripId
                  ? {
                      ...t,
                      distanceKm: res.distanceKm,
                      currentLocation: res.currentLocation,
                      status: res.status,
                    }
                  : t
              )
            );
            if (res.arrivedDrop || prevIdx + 1 >= path.length) {
              setSimulatorOn(false);
            }
          })
          .catch(() => setSimulatorOn(false));

        return prevIdx + 1;
      });
    }, 3000);

    return () => clearInterval(timer);
  }, [simulatorOn, activeTripId, activeTripStatus]);

  const toggleSimulator = (next: boolean) => {
    if (next && activeTrip) {
      simPathRef.current = buildSimulatorPath(activeTrip, 10);
      setSimIndex(0);
    }
    setSimulatorOn(next);
  };

  const transitionTrip = async (
    trip: Trip,
    status: TripStatus,
    options?: { photoUris?: string[]; rejectionReason?: string; note?: string }
  ): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    try {
      const updated = await updateTripStatus(trip.id, {
        status,
        photoUris: options?.photoUris,
        rejectionReason: options?.rejectionReason,
        note: options?.note,
      });
      setTrips((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      return true;
    } catch (err: any) {
      Alert.alert(
        'Action Failed',
        err?.response?.data?.error ||
          err?.message ||
          'Could not update trip status'
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCameraCaptured = async (uri: string) => {
    if (cameraPurpose === 'condition') {
      setConditionPhotos((prev) => [...prev, uri]);
      return;
    }

    if (cameraPurpose === 'pod' && activeTrip) {
      await transitionTrip(activeTrip, 'completed', {
        photoUris: [uri],
        note: 'Proof of delivery captured',
      });
    }
  };

  const confirmAcceptWithPhotos = async () => {
    if (!acceptModalTrip || conditionPhotos.length === 0) {
      Alert.alert(
        'Condition Photo Required',
        'Capture at least one vehicle condition photo before accepting.'
      );
      return;
    }

    const ok = await transitionTrip(acceptModalTrip, 'accepted', {
      photoUris: [...conditionPhotos],
      note: `Accepted with ${conditionPhotos.length} condition photo(s)`,
    });

    if (ok) {
      setAcceptModalTrip(null);
      setConditionPhotos([]);
    }
  };

  const submitReject = async () => {
    if (!rejectTrip) return;
    const reason = rejectReason.trim() || 'Rejected by driver';
    const ok = await transitionTrip(rejectTrip, 'rejected', {
      rejectionReason: reason,
    });
    if (ok) {
      setRejectTrip(null);
      setRejectReason('');
    }
  };

  if (loading && trips.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#059669" />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTrips('refresh')}
        />
      }
    >
      {activeTrip ? (
        <View style={styles.activeCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.tripCode}>{activeTrip.tripCode}</Text>
            <TripStatusBadge status={activeTrip.status} />
          </View>

          <Text style={styles.routeText}>
            {activeTrip.from.address} → {activeTrip.to.address}
          </Text>

          {activeTrip.loadDescription ? (
            <Text style={styles.loadText}>{activeTrip.loadDescription}</Text>
          ) : null}

          <View style={styles.infoGrid}>
            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Vehicle</Text>
              <Text style={styles.infoVal}>
                {activeTrip.vehicle?.number || '—'}
              </Text>
            </View>
            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Distance</Text>
              <Text style={styles.infoVal}>
                {activeTrip.distanceKm.toFixed(2)} km
              </Text>
            </View>
            <View style={styles.infoBox}>
              <Text style={styles.infoLabel}>Advance</Text>
              <Text style={styles.infoVal}>₹{activeTrip.advance}</Text>
            </View>
          </View>

          {activeTrip.status === 'in_progress' ? (
            <View style={styles.trackingPanel}>
              <View style={styles.trackingRow}>
                <Ionicons name="radio" size={16} color="#059669" />
                <Text style={styles.trackingText}>
                  {trackingNote || 'Starting GPS tracking...'}
                </Text>
              </View>

              <View style={styles.simRow}>
                <View style={styles.simLabelWrap}>
                  <Text style={styles.simTitle}>Demo Route Simulator</Text>
                  <Text style={styles.simSubtitle}>
                    {simulatorOn
                      ? `Streaming point ${simIndex}/10 along route...`
                      : 'Feeds simulated GPS points every 3s'}
                  </Text>
                </View>
                <Switch value={simulatorOn} onValueChange={toggleSimulator} />
              </View>
            </View>
          ) : null}

          {activeTrip.status === 'assigned' ? (
            <View style={styles.actionsRow}>
              <Pressable
                style={[styles.actionBtn, styles.rejectBtn]}
                onPress={() => setRejectTrip(activeTrip)}
                disabled={busy}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, styles.acceptBtn]}
                onPress={() => {
                  setConditionPhotos([]);
                  setAcceptModalTrip(activeTrip);
                }}
                disabled={busy}
              >
                <Text style={styles.primaryBtnText}>Accept (Photo Check)</Text>
              </Pressable>
            </View>
          ) : null}

          {activeTrip.status === 'accepted' ? (
            <Pressable
              style={[styles.fullActionBtn, busy && styles.disabled]}
              onPress={() => transitionTrip(activeTrip, 'in_progress')}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="play" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Start Trip</Text>
                </>
              )}
            </Pressable>
          ) : null}

          {activeTrip.status === 'in_progress' ? (
            <Pressable
              style={[styles.fullActionBtn, busy && styles.disabled]}
              onPress={() => transitionTrip(activeTrip, 'arrived_drop')}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="flag" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Mark Arrived at Drop</Text>
                </>
              )}
            </Pressable>
          ) : null}

          {activeTrip.status === 'arrived_drop' ? (
            <Pressable
              style={[
                styles.fullActionBtn,
                { backgroundColor: '#1D4ED8' },
                busy && styles.disabled,
              ]}
              onPress={() => setCameraPurpose('pod')}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="camera" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    Complete Trip (Capture POD)
                  </Text>
                </>
              )}
            </Pressable>
          ) : null}

          {['accepted', 'in_progress', 'arrived_drop'].includes(
            activeTrip.status
          ) ? (
            <Pressable
              style={styles.expenseShortcutBtn}
              onPress={() => setExpenseModalOpen(true)}
            >
              <Ionicons name="receipt-outline" size={17} color="#059669" />
              <Text style={styles.expenseShortcutText}>
                Add Expense (Receipt + GPS)
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            style={styles.detailLink}
            onPress={() => router.push(`/trip/${activeTrip.id}`)}
          >
            <Text style={styles.detailLinkText}>View Full Trip File →</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Ionicons name="navigate-outline" size={38} color="#94A3B8" />
          <Text style={styles.emptyTitle}>No Active Trip</Text>
          <Text style={styles.emptySubtitle}>
            When the owner assigns you a trip, it will appear here. Pull down
            to refresh.
          </Text>
        </View>
      )}

      {otherTrips.length > 0 ? (
        <View style={styles.recentSection}>
          <Text style={styles.sectionTitle}>Recent Trips</Text>
          {otherTrips.map((item) => (
            <Pressable
              key={item.id}
              style={styles.recentCard}
              onPress={() => router.push(`/trip/${item.id}`)}
            >
              <View style={styles.cardHeader}>
                <Text style={styles.tripCode}>{item.tripCode}</Text>
                <TripStatusBadge status={item.status} />
              </View>
              <Text style={styles.recentRoute}>
                {item.from.address} → {item.to.address}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Vehicle Condition Check Modal before Accept */}
      <Modal
        visible={!!acceptModalTrip}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!busy) setAcceptModalTrip(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.modalTitle}>Vehicle Condition Check</Text>
              <Pressable
                onPress={() => setAcceptModalTrip(null)}
                disabled={busy}
              >
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>
            <Text style={styles.modalHint}>
              Capture at least 1 photo of the truck / tyres / load before
              accepting {acceptModalTrip?.tripCode}.
            </Text>

            <ScrollView horizontal contentContainerStyle={styles.thumbRow}>
              {conditionPhotos.map((uri, idx) => (
                <View key={`${uri}-${idx}`} style={styles.thumbWrap}>
                  <Image source={{ uri }} style={styles.thumb} />
                  {!busy ? (
                    <Pressable
                      style={styles.removePhotoBtn}
                      onPress={() =>
                        setConditionPhotos((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                    >
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                    </Pressable>
                  ) : null}
                </View>
              ))}
              <Pressable
                style={[styles.addPhotoTile, busy && styles.disabled]}
                onPress={() => setCameraPurpose('condition')}
                disabled={busy}
              >
                <Ionicons name="camera-outline" size={26} color="#059669" />
                <Text style={styles.addPhotoText}>Add Photo</Text>
              </Pressable>
            </ScrollView>

            <Pressable
              style={[
                styles.fullActionBtn,
                (conditionPhotos.length === 0 || busy) && styles.disabled,
              ]}
              onPress={confirmAcceptWithPhotos}
              disabled={conditionPhotos.length === 0 || busy}
            >
              {busy ? (
                <>
                  <ActivityIndicator color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    Uploading & Accepting...
                  </Text>
                </>
              ) : (
                <Text style={styles.primaryBtnText}>
                  Confirm & Accept ({conditionPhotos.length})
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Reject Reason Modal */}
      <Modal
        visible={!!rejectTrip}
        animationType="fade"
        transparent
        onRequestClose={() => setRejectTrip(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Trip</Text>
            <TextInput
              style={styles.input}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Reason for rejecting (e.g. vehicle maintenance)"
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.actionsRow}>
              <Pressable
                style={[styles.actionBtn, styles.cancelBtn]}
                onPress={() => setRejectTrip(null)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, styles.rejectConfirmBtn]}
                onPress={submitReject}
              >
                <Text style={styles.primaryBtnText}>Confirm Reject</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <CameraCaptureModal
        visible={cameraPurpose !== null}
        title={
          cameraPurpose === 'pod'
            ? 'Proof of Delivery (POD)'
            : 'Vehicle Condition Photo'
        }
        onClose={() => setCameraPurpose(null)}
        onCapture={handleCameraCaptured}
      />

      <AddExpenseModal
        visible={expenseModalOpen}
        tripId={activeTrip?.id || null}
        tripCode={activeTrip?.tripCode}
        onClose={() => setExpenseModalOpen(false)}
        onCreated={() => {}}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, gap: 16, backgroundColor: '#F8FAFC', flexGrow: 1 },
  activeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tripCode: { fontSize: 13, fontWeight: '800', color: '#059669' },
  routeText: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  loadText: { fontSize: 13, color: '#475569' },
  infoGrid: { flexDirection: 'row', gap: 8 },
  infoBox: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  infoLabel: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  infoVal: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  trackingPanel: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  trackingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trackingText: { fontSize: 12, fontWeight: '700', color: '#065F46', flex: 1 },
  simRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#A7F3D0',
    paddingTop: 8,
  },
  simLabelWrap: { flex: 1, paddingRight: 8 },
  simTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  simSubtitle: { fontSize: 11, color: '#047857' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  acceptBtn: { backgroundColor: '#059669' },
  rejectBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  rejectText: { color: '#DC2626', fontWeight: '700', fontSize: 14 },
  fullActionBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.55 },
  expenseShortcutBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  expenseShortcutText: { color: '#059669', fontWeight: '700', fontSize: 14 },
  detailLink: { alignItems: 'center', paddingTop: 4 },
  detailLinkText: { color: '#1D4ED8', fontSize: 14, fontWeight: '600' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  recentSection: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  recentCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  recentRoute: { fontSize: 14, fontWeight: '600', color: '#334155' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  modalHint: { fontSize: 13, color: '#475569' },
  thumbRow: { gap: 10, paddingVertical: 4 },
  thumbWrap: { position: 'relative' },
  thumb: { width: 92, height: 92, borderRadius: 10, backgroundColor: '#E2E8F0' },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoTile: {
    width: 92,
    height: 92,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  addPhotoText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  cancelBtn: { backgroundColor: '#F1F5F9' },
  cancelText: { color: '#334155', fontWeight: '600', fontSize: 14 },
  rejectConfirmBtn: { backgroundColor: '#DC2626' },
});
