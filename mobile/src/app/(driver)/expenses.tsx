import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { fetchMyExpenses, resolveAssetUrl } from '@/services/api';
import { Expense, TripStatus, TripWallet } from '@/types/fleet';
import { AddExpenseModal } from '@/components/AddExpenseModal';

const MODE_LABELS: Record<string, string> = {
  cash_advance: 'Cash Advance',
  fastag: 'FASTag',
  owner_paid: 'Owner Paid',
};

export default function DriverExpensesScreen() {
  const [trip, setTrip] = useState<{
    id: string;
    tripCode: string;
    status: TripStatus;
    from: { address: string };
    to: { address: string };
    advance: number;
  } | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [wallet, setWallet] = useState<TripWallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await fetchMyExpenses();
      setTrip(data.trip);
      setExpenses(data.expenses);
      setWallet(data.wallet);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Could not load expenses'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const canAddExpense =
    trip &&
    ['accepted', 'in_progress', 'arrived_drop'].includes(trip.status);

  const spendRatio =
    wallet && wallet.advanceGiven > 0
      ? Math.min(1, wallet.cashSpent / wallet.advanceGiven)
      : 0;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#059669" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={expenses}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
          />
        }
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            {trip && wallet ? (
              <View style={styles.walletCard}>
                <View style={styles.walletTop}>
                  <Text style={styles.walletTitle}>
                    Advance Wallet · {trip.tripCode}
                  </Text>
                  <Text style={styles.walletRemain}>
                    ₹{wallet.remainingAdvance} left
                  </Text>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: `${Math.round(spendRatio * 100)}%`,
                        backgroundColor:
                          wallet.remainingAdvance < 0 ? '#DC2626' : '#059669',
                      },
                    ]}
                  />
                </View>

                <View style={styles.walletMetrics}>
                  <Text style={styles.walletMeta}>
                    Advance: ₹{wallet.advanceGiven}
                  </Text>
                  <Text style={styles.walletMeta}>
                    Cash Spent: ₹{wallet.cashSpent}
                  </Text>
                  <Text style={styles.walletMeta}>
                    Total: ₹{wallet.totalExpenses}
                  </Text>
                </View>

                {canAddExpense ? (
                  <Pressable
                    style={styles.addBtn}
                    onPress={() => setModalOpen(true)}
                  >
                    <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.addBtnText}>Add Expense</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.lockedHint}>
                    Expenses are locked for trips in &ldquo;{trip.status}&rdquo; status.
                  </Text>
                )}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No Trip Assigned</Text>
                <Text style={styles.emptySubtitle}>
                  Your advance wallet and receipts will appear once a trip is
                  assigned.
                </Text>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          trip ? (
            <View style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No expenses logged yet</Text>
              <Text style={styles.emptySubtitle}>
                Tap Add Expense to snap a petrol, toll, or food bill.
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const thumb = resolveAssetUrl(item.receiptUrl);
          return (
            <View style={styles.expenseCard}>
              {thumb ? (
                <Image source={{ uri: thumb }} style={styles.thumb} />
              ) : null}
              <View style={styles.expenseBody}>
                <View style={styles.rowBetween}>
                  <Text style={styles.expenseType}>
                    {item.type.toUpperCase()}
                    {item.litres ? ` · ${item.litres} L` : ''}
                  </Text>
                  <Text style={styles.expenseAmount}>₹{item.amount}</Text>
                </View>

                <Text style={styles.expenseMeta}>
                  {MODE_LABELS[item.paymentMode] || item.paymentMode} ·{' '}
                  {new Date(item.capturedAt).toLocaleTimeString()}
                </Text>

                {item.note ? (
                  <Text style={styles.expenseNote}>{item.note}</Text>
                ) : null}

                <View style={styles.flagRow}>
                  {item.flags.offRoute ? (
                    <View style={styles.flagCrit}>
                      <Text style={styles.flagCritText}>
                        Off-Route ({item.flags.offRouteKm} km)
                      </Text>
                    </View>
                  ) : null}
                  {item.flags.lowConfidenceGps ? (
                    <View style={styles.flagWarn}>
                      <Text style={styles.flagWarnText}>Low GPS Conf.</Text>
                    </View>
                  ) : null}
                  {item.flags.mileageAlert ? (
                    <View style={styles.flagWarn}>
                      <Text style={styles.flagWarnText}>Mileage Alert</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
          );
        }}
      />

      <AddExpenseModal
        visible={modalOpen}
        tripId={trip?.id || null}
        tripCode={trip?.tripCode}
        onClose={() => setModalOpen(false)}
        onCreated={({ expense, wallet: updatedWallet }) => {
          setExpenses((prev) => [expense, ...prev]);
          setWallet(updatedWallet);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  listContent: { padding: 16, gap: 12 },
  headerBlock: { marginBottom: 4 },
  walletCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  walletTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  walletTitle: { fontSize: 13, fontWeight: '700', color: '#94A3B8' },
  walletRemain: { fontSize: 20, fontWeight: '800', color: '#10B981' },
  progressTrack: {
    height: 8,
    backgroundColor: '#1E293B',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: { height: 8, borderRadius: 4 },
  walletMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  walletMeta: { fontSize: 12, color: '#CBD5E1', fontWeight: '600' },
  addBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  lockedHint: { fontSize: 12, color: '#94A3B8', textAlign: 'center' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', textAlign: 'center' },
  expenseCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
  },
  expenseBody: { flex: 1, gap: 4 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expenseType: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  expenseAmount: { fontSize: 16, fontWeight: '800', color: '#059669' },
  expenseMeta: { fontSize: 12, color: '#64748B' },
  expenseNote: { fontSize: 12, color: '#334155' },
  flagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  flagCrit: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  flagCritText: { fontSize: 11, fontWeight: '700', color: '#991B1B' },
  flagWarn: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  flagWarnText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
});
