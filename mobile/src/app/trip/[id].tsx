import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { FleetMap } from '@/components/FleetMap';
import {
  fetchTripById,
  fetchTripExpenses,
  fetchTripPoints,
  fetchTripReport,
  resolveAssetUrl,
  updateTripStatus,
} from '@/services/api';
import {
  shareSettlementPdf,
  shareSettlementText,
} from '@/services/settlementExport';
import { useAuth } from '@/hooks/useAuth';
import { usePolling } from '@/hooks/usePolling';
import {
  Expense,
  RouteBreadcrumb,
  Trip,
  TripWallet,
} from '@/types/fleet';
import { TripStatusBadge } from '@/components/TripStatusBadge';

export default function TripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [points, setPoints] = useState<RouteBreadcrumb[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [wallet, setWallet] = useState<TripWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [settling, setSettling] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);

  const loadTrip = useCallback(
    async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
      if (!id) return;
      if (mode === 'refresh') setRefreshing(true);
      else if (mode === 'initial') setLoading(true);
      try {
        const [data, pts, expRes] = await Promise.all([
          fetchTripById(String(id)),
          fetchTripPoints(String(id)).catch(() => []),
          fetchTripExpenses(String(id)).catch(() => ({
            expenses: [],
            wallet: null,
          })),
        ]);
        setTrip(data);
        setPoints(pts);
        setExpenses(expRes.expenses);
        setWallet(expRes.wallet);
      } catch (err: any) {
        if (mode !== 'silent') {
          Alert.alert(
            'Error',
            err?.response?.data?.error || 'Could not load trip details'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useFocusEffect(
    useCallback(() => {
      loadTrip('initial');
    }, [loadTrip])
  );

  usePolling(
    () => loadTrip('silent'),
    5000,
    trip?.status === 'in_progress'
  );

  const handleSettle = async () => {
    if (!trip) return;
    setSettling(true);
    try {
      const updated = await updateTripStatus(trip.id, {
        status: 'settled',
        note: 'Settled by owner',
      });
      setTrip(updated);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Could not settle trip'
      );
    } finally {
      setSettling(false);
    }
  };

  const copyValue = async (value: string, label: string) => {
    await Clipboard.setStringAsync(value);
    setCopiedLabel(label);
    setTimeout(() => setCopiedLabel(null), 1800);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  if (!trip) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Trip not found.</Text>
      </View>
    );
  }

  const podUrl = resolveAssetUrl(trip.podPhotoUrl);
  const centerLat =
    trip.currentLocation?.lat ?? trip.from.lat ?? points[0]?.lat ?? null;
  const centerLng =
    trip.currentLocation?.lng ?? trip.from.lng ?? points[0]?.lng ?? null;

  const totalCost = (wallet?.totalExpenses || 0) + trip.driverPay;
  const liveProfit =
    trip.freight !== undefined ? trip.freight - totalCost : null;
  const costRatio =
    trip.freight && trip.freight > 0
      ? Math.min(1, totalCost / trip.freight)
      : 0;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTrip('refresh')}
        />
      }
    >
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Pressable
            style={styles.codeRow}
            onPress={() => copyValue(trip.tripCode, 'Trip ID copied')}
          >
            <Text style={styles.tripCode}>{trip.tripCode}</Text>
            <Ionicons name="copy-outline" size={15} color="#1D4ED8" />
            {copiedLabel ? (
              <Text style={styles.copiedText}>{copiedLabel}</Text>
            ) : null}
          </Pressable>
          <TripStatusBadge status={trip.status} />
        </View>

        <Text style={styles.routeTitle}>
          {trip.from.address} → {trip.to.address}
        </Text>

        {trip.loadDescription ? (
          <Text style={styles.subtle}>{trip.loadDescription}</Text>
        ) : null}

        {trip.rejectionReason ? (
          <View style={styles.rejectBanner}>
            <Text style={styles.rejectBannerText}>
              Rejection reason: {trip.rejectionReason}
            </Text>
          </View>
        ) : null}
      </View>

      {user?.role === 'admin' && liveProfit !== null ? (
        <View style={styles.profitCard}>
          <View style={styles.headerRow}>
            <Text style={styles.profitTitle}>Live Trip Profit Meter</Text>
            <Text
              style={[
                styles.profitAmount,
                { color: liveProfit >= 0 ? '#10B981' : '#EF4444' },
              ]}
            >
              ₹{liveProfit.toFixed(0)}
            </Text>
          </View>
          <View style={styles.meterTrack}>
            <View
              style={[
                styles.meterFill,
                {
                  width: `${Math.round(costRatio * 100)}%`,
                  backgroundColor: liveProfit >= 0 ? '#F59E0B' : '#EF4444',
                },
              ]}
            />
          </View>
          <Text style={styles.meterCaption}>
            Freight ₹{trip.freight} − Expenses ₹{wallet?.totalExpenses || 0} −
            Driver Pay ₹{trip.driverPay}
          </Text>
        </View>
      ) : null}

      {typeof centerLat === 'number' && typeof centerLng === 'number' ? (
        <View style={styles.mapCard}>
          <View style={styles.map}>
            <FleetMap
              routes={[
                {
                  id: trip.id,
                  label: trip.vehicle?.number || trip.tripCode,
                  subtitle: `${trip.from.address} → ${trip.to.address}`,
                  color: '#1D4ED8',
                  pickupLocation:
                    typeof trip.from.lat === 'number' &&
                    typeof trip.from.lng === 'number'
                      ? {
                          lat: trip.from.lat,
                          lng: trip.from.lng,
                          address: trip.from.address,
                        }
                      : null,
                  currentLocation:
                    typeof trip.currentLocation?.lat === 'number' &&
                    typeof trip.currentLocation?.lng === 'number'
                      ? {
                          lat: trip.currentLocation.lat,
                          lng: trip.currentLocation.lng,
                        }
                      : typeof trip.from.lat === 'number' &&
                          typeof trip.from.lng === 'number'
                        ? { lat: trip.from.lat, lng: trip.from.lng }
                        : null,
                  dropLocation:
                    typeof trip.to.lat === 'number' &&
                    typeof trip.to.lng === 'number'
                      ? {
                          lat: trip.to.lat,
                          lng: trip.to.lng,
                          address: trip.to.address,
                        }
                      : null,
                  plannedPoints: trip.plannedPath || [],
                  points: points.map((p) => ({ lat: p.lat, lng: p.lng })),
                },
              ]}
              selectedId={trip.id}
              initialRegion={{
                latitude: centerLat,
                longitude: centerLng,
                latitudeDelta: 0.45,
                longitudeDelta: 0.45,
              }}
            />
          </View>
          <View style={styles.mapFooter}>
            <Text style={styles.mapMeta}>
              Distance: {trip.distanceKm.toFixed(2)} km · {points.length} route
              points
              {trip.currentLocation?.updatedAt
                ? ` · Live GPS ${new Date(trip.currentLocation.updatedAt).toLocaleTimeString()}`
                : ''}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Assignment & Advance Wallet</Text>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Driver</Text>
          <View style={styles.inlineRow}>
            <Text style={styles.detailVal}>{trip.driver?.name || '—'}</Text>
            {trip.driver?.phone ? (
              <Pressable
                style={styles.callChip}
                onPress={() => Linking.openURL(`tel:${trip.driver.phone}`)}
              >
                <Ionicons name="call-outline" size={14} color="#059669" />
                <Text style={styles.callText}>Call</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Vehicle</Text>
          <Pressable
            style={styles.inlineRow}
            onPress={() =>
              trip.vehicle?.number &&
              copyValue(trip.vehicle.number, 'Vehicle # copied')
            }
          >
            <Text style={styles.detailVal}>
              {trip.vehicle?.number} ({trip.vehicle?.model})
            </Text>
            <Ionicons name="copy-outline" size={13} color="#64748B" />
          </Pressable>
        </View>
        {trip.plannedDistanceKm !== null &&
        trip.plannedDistanceKm !== undefined ? (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Planned Road Distance</Text>
            <Text style={styles.detailVal}>
              {trip.plannedDistanceKm} km
              {trip.plannedDurationMinutes
                ? ` (~${Math.floor(trip.plannedDurationMinutes / 60)}h ${trip.plannedDurationMinutes % 60}m)`
                : ''}
            </Text>
          </View>
        ) : null}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>GPS Distance</Text>
          <Text style={styles.detailVal}>{trip.distanceKm.toFixed(2)} km</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Cash Advance Given</Text>
          <Text style={styles.detailVal}>₹{trip.advance}</Text>
        </View>
        {wallet ? (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Advance Remaining</Text>
            <Text style={styles.detailVal}>₹{wallet.remainingAdvance}</Text>
          </View>
        ) : null}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Driver Pay</Text>
          <Text style={styles.detailVal}>₹{trip.driverPay}</Text>
        </View>
      </View>

      {expenses.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Logged Expenses ({expenses.length})
          </Text>
          {expenses.map((exp) => (
            <View key={exp.id} style={styles.expenseItem}>
              <View style={styles.headerRow}>
                <Text style={styles.expType}>
                  {exp.type.toUpperCase()}
                  {exp.litres ? ` (${exp.litres} L)` : ''}
                </Text>
                <Text style={styles.expAmt}>₹{exp.amount}</Text>
              </View>
              <Text style={styles.subtle}>
                {exp.paymentMode.replace('_', ' ')} ·{' '}
                {new Date(exp.capturedAt).toLocaleString()}
              </Text>
              {exp.flags.offRoute ? (
                <Text style={styles.flagBadgeText}>
                  FLAGGED: {exp.flags.offRouteKm} km off route
                </Text>
              ) : null}
              {exp.flags.mileageAlert ? (
                <Text style={styles.warnBadgeText}>
                  MILEAGE ALERT: {exp.flags.mileageNote}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {user?.role === 'admin' && trip.status === 'completed' ? (
        <Pressable
          style={[styles.settleBtn, settling && styles.disabled]}
          onPress={handleSettle}
          disabled={settling}
        >
          {settling ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.settleBtnText}>Mark Trip as Settled</Text>
          )}
        </Pressable>
      ) : null}

      {user?.role === 'admin' &&
      ['completed', 'settled'].includes(trip.status) ? (
        <View style={styles.shareRow}>
          <Pressable
            style={[styles.shareSheetBtn, styles.shareTextBtn]}
            onPress={async () => {
              const rep = await fetchTripReport(trip.id);
              await shareSettlementText(rep);
            }}
          >
            <Ionicons name="share-outline" size={17} color="#1D4ED8" />
            <Text style={styles.shareTextBtnLabel}>Share Settlement</Text>
          </Pressable>
          <Pressable
            style={[styles.shareSheetBtn, styles.sharePdfBtn]}
            onPress={async () => {
              const rep = await fetchTripReport(trip.id);
              await shareSettlementPdf(rep);
            }}
          >
            <Ionicons name="document-text-outline" size={17} color="#FFFFFF" />
            <Text style={styles.sharePdfBtnLabel}>Export PDF</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Status Timeline</Text>
        {trip.statusHistory.map((item, idx) => (
          <View key={`${item.status}-${idx}`} style={styles.timelineRow}>
            <View style={styles.timelineDot} />
            <View style={styles.timelineBody}>
              <View style={styles.headerRow}>
                <Text style={styles.timelineStatus}>
                  {item.status.replace('_', ' ').toUpperCase()}
                </Text>
                <Text style={styles.timelineTime}>
                  {new Date(item.changedAt).toLocaleString()}
                </Text>
              </View>
              {item.note ? (
                <Text style={styles.timelineNote}>{item.note}</Text>
              ) : null}
            </View>
          </View>
        ))}
      </View>

      {trip.conditionPhotos.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Vehicle Condition Photos</Text>
          <ScrollView horizontal contentContainerStyle={styles.galleryRow}>
            {trip.conditionPhotos.map((path, idx) => {
              const url = resolveAssetUrl(path);
              if (!url) return null;
              return (
                <Image
                  key={`${path}-${idx}`}
                  source={{ uri: url }}
                  style={styles.galleryImg}
                />
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {podUrl ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Proof of Delivery (POD)</Text>
          <Image
            source={{ uri: podUrl }}
            style={styles.podImg}
            resizeMode="cover"
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 15, color: '#64748B' },
  container: { padding: 16, gap: 14, backgroundColor: '#F8FAFC' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profitCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  profitTitle: { fontSize: 13, fontWeight: '700', color: '#94A3B8' },
  profitAmount: { fontSize: 20, fontWeight: '800' },
  meterTrack: {
    height: 8,
    backgroundColor: '#1E293B',
    borderRadius: 4,
    overflow: 'hidden',
  },
  meterFill: { height: 8, borderRadius: 4 },
  meterCaption: { fontSize: 12, color: '#CBD5E1' },
  mapCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  map: { height: 200 },
  mapFooter: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  mapMeta: { fontSize: 12, fontWeight: '600', color: '#475569' },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tripCode: { fontSize: 14, fontWeight: '800', color: '#1D4ED8' },
  copiedText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  routeTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  subtle: { fontSize: 13, color: '#475569' },
  rejectBanner: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  rejectBannerText: { fontSize: 13, color: '#991B1B', fontWeight: '600' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  detailLabel: { fontSize: 13, color: '#64748B' },
  detailVal: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  callChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  callText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  expenseItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 3,
  },
  expType: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  expAmt: { fontSize: 14, fontWeight: '800', color: '#059669' },
  flagBadgeText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  warnBadgeText: { fontSize: 12, fontWeight: '700', color: '#D97706' },
  settleBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  settleBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  shareRow: { flexDirection: 'row', gap: 10 },
  shareSheetBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  shareTextBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  shareTextBtnLabel: { color: '#1D4ED8', fontSize: 14, fontWeight: '700' },
  sharePdfBtn: { backgroundColor: '#1D4ED8' },
  sharePdfBtnLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  timelineRow: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#1D4ED8',
    marginTop: 5,
  },
  timelineBody: { flex: 1, gap: 2 },
  timelineStatus: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  timelineTime: { fontSize: 11, color: '#64748B' },
  timelineNote: { fontSize: 12, color: '#475569' },
  galleryRow: { gap: 10 },
  galleryImg: {
    width: 120,
    height: 120,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  podImg: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
});
