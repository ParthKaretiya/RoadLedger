import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fetchDriverHistory } from '@/services/api';
import { DriverHistoryResponse } from '@/types/fleet';
import { TripStatusBadge } from '@/components/TripStatusBadge';

export default function DriverHistoryScreen() {
  const router = useRouter();
  const [data, setData] = useState<DriverHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchDriverHistory();
      setData(res);
    } catch (err: any) {
      setError(
        err?.response?.data?.error || 'Could not load trip history'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#059669" />
        <Text style={styles.muted}>Loading trip history...</Text>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={38} color="#DC2626" />
        <Text style={styles.errorText}>{error}</Text>
        <Pressable style={styles.retryBtn} onPress={() => loadHistory()}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.container}
      data={data?.history || []}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadHistory(true)}
        />
      }
      ListHeaderComponent={
        data ? (
          <View style={styles.heroCard}>
            <View style={styles.heroHeader}>
              <Text style={styles.heroLabel}>Total Earnings</Text>
              <View style={styles.trustPill}>
                <Text style={styles.trustText}>
                  Trust Score {data.summary.trustScore}/100
                </Text>
              </View>
            </View>
            <Text style={styles.heroAmount}>
              ₹{data.summary.totalEarnings.toFixed(0)}
            </Text>
            <View style={styles.heroStats}>
              <Text style={styles.heroStat}>
                Completed: {data.summary.completedCount} trips
              </Text>
              <Text style={styles.heroStat}>
                Distance: {data.summary.totalDistanceKm} km
              </Text>
            </View>
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="time-outline" size={38} color="#94A3B8" />
          <Text style={styles.emptyTitle}>No completed trips yet</Text>
          <Text style={styles.muted}>
            Closed trips and earnings summaries will appear here.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={styles.card}
          onPress={() => router.push(`/trip/${item.id}`)}
        >
          <View style={styles.rowBetween}>
            <Text style={styles.tripCode}>
              {item.tripCode} · {item.vehicleNumber}
            </Text>
            <TripStatusBadge status={item.status} />
          </View>
          <Text style={styles.routeText}>
            {item.from} → {item.to}
          </Text>
          <View style={styles.rowBetween}>
            <Text style={styles.metaText}>
              Pay: ₹{item.driverPay} · {item.distanceKm} km
            </Text>
            <Text style={styles.balanceText}>
              {item.remainingAdvance >= 0
                ? `Return ₹${item.remainingAdvance}`
                : `Reimburse ₹${Math.abs(item.remainingAdvance)}`}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { padding: 16, gap: 12, flexGrow: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
    backgroundColor: '#F8FAFC',
  },
  muted: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  errorText: { fontSize: 14, color: '#B91C1C', textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 18,
    gap: 8,
    marginBottom: 4,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroLabel: { fontSize: 12, fontWeight: '700', color: '#94A3B8' },
  trustPill: {
    backgroundColor: '#064E3B',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  trustText: { fontSize: 11, fontWeight: '700', color: '#A7F3D0' },
  heroAmount: { fontSize: 30, fontWeight: '800', color: '#10B981' },
  heroStats: { flexDirection: 'row', justifyContent: 'space-between' },
  heroStat: { fontSize: 12, color: '#CBD5E1', fontWeight: '600' },
  emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tripCode: { fontSize: 12, fontWeight: '800', color: '#059669' },
  routeText: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  metaText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  balanceText: { fontSize: 12, color: '#1D4ED8', fontWeight: '700' },
});
