import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fetchTrips } from '@/services/api';
import { Trip } from '@/types/fleet';
import { TripStatusBadge } from '@/components/TripStatusBadge';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'completed', label: 'Completed' },
  { key: 'settled', label: 'Settled' },
];

export default function AdminTripsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState('all');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrips = useCallback(
    async (selectedFilter = filter, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const list = await fetchTrips(selectedFilter);
        setTrips(list);
      } catch (err: any) {
        Alert.alert(
          'Error',
          err?.response?.data?.error || 'Could not load trips'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter]
  );

  useFocusEffect(
    useCallback(() => {
      loadTrips(filter);
    }, [filter, loadTrips])
  );

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.filterRow}>
          {FILTERS.map((f) => (
            <Pressable
              key={f.key}
              style={[
                styles.filterChip,
                filter === f.key && styles.filterChipActive,
              ]}
              onPress={() => setFilter(f.key)}
            >
              <Text
                style={[
                  styles.filterText,
                  filter === f.key && styles.filterTextActive,
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          style={styles.createBtn}
          onPress={() => router.push('/(admin)/trips/create')}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.createBtnText}>New Trip</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <FlatList
          data={trips}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadTrips(filter, true)}
            />
          }
          contentContainerStyle={
            trips.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons
                name="document-text-outline"
                size={40}
                color="#94A3B8"
              />
              <Text style={styles.emptyTitle}>No trips found</Text>
              <Text style={styles.emptySubtitle}>
                Tap New Trip to assign a route, driver, vehicle, and cash
                advance.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => router.push(`/trip/${item.id}`)}
            >
              <View style={styles.cardTop}>
                <Text style={styles.tripCode}>{item.tripCode}</Text>
                <TripStatusBadge status={item.status} />
              </View>

              <Text style={styles.routeText} numberOfLines={2}>
                {item.from.address} → {item.to.address}
              </Text>

              <View style={styles.metaRow}>
                <Text style={styles.metaItem}>
                  Driver: {item.driver?.name || '—'}
                </Text>
                <Text style={styles.metaItem}>
                  Vehicle: {item.vehicle?.number || '—'}
                </Text>
              </View>

              <View style={styles.moneyRow}>
                <Text style={styles.moneyChip}>
                  Freight: ₹{item.freight ?? 0}
                </Text>
                <Text style={styles.moneyChip}>Advance: ₹{item.advance}</Text>
                <Text style={styles.moneyChip}>Pay: ₹{item.driverPay}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  filterChipActive: { backgroundColor: '#1D4ED8' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1D4ED8',
    paddingVertical: 10,
    borderRadius: 10,
  },
  createBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  listContent: { padding: 16, gap: 12 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyBox: { alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 14, color: '#64748B', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tripCode: { fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
  routeText: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaItem: { fontSize: 13, color: '#475569' },
  moneyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  moneyChip: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
});
