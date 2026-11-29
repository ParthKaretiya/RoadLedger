import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BiometricGate } from '@/components/BiometricGate';
import { fetchMonthlyReport, fetchTripReport } from '@/services/api';
import {
  copySettlement,
  shareSettlementPdf,
  shareSettlementText,
} from '@/services/settlementExport';
import {
  ExpenseType,
  MonthlyReport,
  TripSettlementReport,
} from '@/types/fleet';

function currentMonthString(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const CATEGORIES: ExpenseType[] = ['petrol', 'toll', 'food', 'repair', 'other'];

function ReportsDashboardContent() {
  const [month, setMonth] = useState(currentMonthString());
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedSettlement, setSelectedSettlement] =
    useState<TripSettlementReport | null>(null);
  const [loadingSheet, setLoadingSheet] = useState(false);

  const loadReport = useCallback(
    async (targetMonth = month, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await fetchMonthlyReport(targetMonth);
        setReport(data);
      } catch (err: any) {
        setError(
          err?.response?.data?.error || 'Could not load monthly reports'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month]
  );

  useFocusEffect(
    useCallback(() => {
      loadReport(month);
    }, [month, loadReport])
  );

  const openSettlementSheet = async (tripId: string) => {
    setLoadingSheet(true);
    try {
      const sheet = await fetchTripReport(tripId);
      setSelectedSettlement(sheet);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Could not load settlement sheet'
      );
    } finally {
      setLoadingSheet(false);
    }
  };

  if (loading && !report) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.muted}>Loading P&L reports...</Text>
      </View>
    );
  }

  if (error && !report) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={38} color="#DC2626" />
        <Text style={styles.errorText}>{error}</Text>
        <Pressable
          style={styles.retryBtn}
          onPress={() => loadReport(month)}
        >
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const maxCatExpense = Math.max(
    1,
    ...CATEGORIES.map((c) => report?.expensesByCategory[c] || 0)
  );

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadReport(month, true)}
        />
      }
    >
      <View style={styles.monthBar}>
        <Pressable
          style={styles.monthBtn}
          onPress={() => setMonth((m) => shiftMonth(m, -1))}
        >
          <Ionicons name="chevron-back" size={20} color="#0F172A" />
        </Pressable>
        <Text style={styles.monthLabel}>{month}</Text>
        <Pressable
          style={styles.monthBtn}
          onPress={() => setMonth((m) => shiftMonth(m, 1))}
        >
          <Ionicons name="chevron-forward" size={20} color="#0F172A" />
        </Pressable>
      </View>

      {report ? (
        <>
          <View style={styles.heroCard}>
            <Text style={styles.heroLabel}>Net Monthly Profit</Text>
            <Text
              style={[
                styles.heroAmount,
                {
                  color:
                    report.summary.netProfit >= 0 ? '#10B981' : '#EF4444',
                },
              ]}
            >
              ₹{report.summary.netProfit.toFixed(0)}
            </Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Freight</Text>
                <Text style={styles.heroStatVal}>
                  ₹{report.summary.totalFreight}
                </Text>
              </View>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Expenses</Text>
                <Text style={styles.heroStatVal}>
                  ₹{report.summary.totalExpenses}
                </Text>
              </View>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLabel}>Driver Pay</Text>
                <Text style={styles.heroStatVal}>
                  ₹{report.summary.totalDriverPay}
                </Text>
              </View>
            </View>
            <View style={styles.heroFooter}>
              <Text style={styles.heroMeta}>
                Closed: {report.summary.closedTrips}/{report.summary.totalTrips}{' '}
                trips
              </Text>
              <Text style={styles.heroMeta}>
                Distance: {report.summary.totalDistanceKm} km
              </Text>
              <Text style={styles.heroMeta}>
                On-time:{' '}
                {report.summary.onTimeRate !== null
                  ? `${report.summary.onTimeRate}%`
                  : 'N/A'}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Expenses by Category</Text>
            {CATEGORIES.map((cat) => {
              const val = report.expensesByCategory[cat] || 0;
              const pct = Math.round((val / maxCatExpense) * 100);
              return (
                <View key={cat} style={styles.catRow}>
                  <View style={styles.catHeader}>
                    <Text style={styles.catName}>{cat.toUpperCase()}</Text>
                    <Text style={styles.catVal}>₹{val}</Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${pct}%` }]} />
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Driver Leaderboard</Text>
            {report.driverLeaderboard.length === 0 ? (
              <Text style={styles.muted}>No driver activity recorded yet.</Text>
            ) : (
              report.driverLeaderboard.map((drv, idx) => (
                <View key={drv.id} style={styles.leaderRow}>
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>#{idx + 1}</Text>
                  </View>
                  <View style={styles.leaderBody}>
                    <Text style={styles.leaderName}>{drv.name}</Text>
                    <Text style={styles.leaderMeta}>
                      {drv.tripsCompleted} trips · {drv.distanceKm} km · Profit
                      ₹{drv.profitGenerated}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.trustBadge,
                      {
                        backgroundColor:
                          drv.trustScore >= 80
                            ? '#DCFCE7'
                            : drv.trustScore >= 60
                              ? '#FEF3C7'
                              : '#FEE2E2',
                      },
                    ]}
                  >
                    <Text style={styles.trustText}>{drv.trustScore}</Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Settlement Sheets ({report.tripSummaries.length})
            </Text>
            {report.tripSummaries.length === 0 ? (
              <Text style={styles.muted}>
                Complete a trip to generate its settlement sheet.
              </Text>
            ) : (
              report.tripSummaries.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.tripRow}
                  onPress={() => openSettlementSheet(item.id)}
                >
                  <View style={styles.tripRowBody}>
                    <Text style={styles.tripCode}>
                      {item.tripCode} · {item.vehicleNumber}
                    </Text>
                    <Text style={styles.tripRoute} numberOfLines={1}>
                      {item.from} → {item.to}
                    </Text>
                    <Text style={styles.tripMeta}>
                      Driver: {item.driverName} · Exp ₹{item.totalExpenses}
                    </Text>
                  </View>
                  <View style={styles.tripProfitWrap}>
                    <Text
                      style={[
                        styles.tripProfit,
                        { color: item.profit >= 0 ? '#059669' : '#DC2626' },
                      ]}
                    >
                      ₹{item.profit}
                    </Text>
                    <Text style={styles.sheetLink}>Sheet →</Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
        </>
      ) : null}

      {loadingSheet ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      ) : null}

      {/* Settlement Sheet Modal */}
      <Modal
        visible={!!selectedSettlement}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedSettlement(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Settlement · {selectedSettlement?.trip.tripCode}
              </Text>
              <Pressable onPress={() => setSelectedSettlement(null)}>
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>

            {selectedSettlement ? (
              <ScrollView contentContainerStyle={styles.sheetBody}>
                <Text style={styles.sheetRoute}>
                  {selectedSettlement.trip.from.address} →{' '}
                  {selectedSettlement.trip.to.address}
                </Text>

                <View style={styles.sheetBox}>
                  <View style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>Freight (Revenue)</Text>
                    <Text style={styles.sheetVal}>
                      ₹{selectedSettlement.settlement.freight}
                    </Text>
                  </View>
                  <View style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>Total Expenses</Text>
                    <Text style={styles.sheetVal}>
                      -₹{selectedSettlement.settlement.totalExpenses}
                    </Text>
                  </View>
                  <View style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>Driver Pay</Text>
                    <Text style={styles.sheetVal}>
                      -₹{selectedSettlement.settlement.driverPay}
                    </Text>
                  </View>
                  <View style={[styles.sheetRow, styles.sheetTotalRow]}>
                    <Text style={styles.sheetTotalLabel}>Net Trip Profit</Text>
                    <Text
                      style={[
                        styles.sheetTotalVal,
                        {
                          color:
                            selectedSettlement.settlement.profit >= 0
                              ? '#059669'
                              : '#DC2626',
                        },
                      ]}
                    >
                      ₹{selectedSettlement.settlement.profit}
                    </Text>
                  </View>
                </View>

                <View style={styles.sheetBox}>
                  <View style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>Advance Given</Text>
                    <Text style={styles.sheetVal}>
                      ₹{selectedSettlement.settlement.advanceGiven}
                    </Text>
                  </View>
                  <View style={styles.sheetRow}>
                    <Text style={styles.sheetLabel}>Cash Spent</Text>
                    <Text style={styles.sheetVal}>
                      ₹{selectedSettlement.settlement.cashSpent}
                    </Text>
                  </View>
                  <View style={[styles.sheetRow, styles.sheetTotalRow]}>
                    <Text style={styles.sheetTotalLabel}>
                      {selectedSettlement.settlement.remainingAdvance >= 0
                        ? 'Driver Returns Cash'
                        : 'Owner Reimburses'}
                    </Text>
                    <Text style={styles.sheetTotalVal}>
                      ₹
                      {Math.abs(
                        selectedSettlement.settlement.remainingAdvance
                      )}
                    </Text>
                  </View>
                </View>

                <View style={styles.shareActions}>
                  <Pressable
                    style={styles.shareBtn}
                    onPress={async () => {
                      await copySettlement(selectedSettlement);
                      Alert.alert('Copied', 'Settlement copied to clipboard.');
                    }}
                  >
                    <Ionicons name="copy-outline" size={18} color="#0F172A" />
                    <Text style={styles.shareBtnText}>Copy</Text>
                  </Pressable>
                  <Pressable
                    style={styles.shareBtn}
                    onPress={() => shareSettlementText(selectedSettlement)}
                  >
                    <Ionicons name="share-outline" size={18} color="#0F172A" />
                    <Text style={styles.shareBtnText}>Text</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.shareBtn, styles.pdfBtn]}
                    onPress={() => shareSettlementPdf(selectedSettlement)}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={18}
                      color="#FFFFFF"
                    />
                    <Text style={styles.pdfBtnText}>PDF</Text>
                  </Pressable>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

export default function AdminReportsScreen() {
  return (
    <BiometricGate>
      <ReportsDashboardContent />
    </BiometricGate>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 10,
    backgroundColor: '#F8FAFC',
  },
  container: { padding: 16, gap: 14, backgroundColor: '#F8FAFC' },
  muted: { fontSize: 13, color: '#64748B' },
  errorText: { fontSize: 14, color: '#B91C1C', textAlign: 'center' },
  retryBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  monthBtn: { padding: 6 },
  monthLabel: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  heroLabel: { fontSize: 12, fontWeight: '700', color: '#94A3B8' },
  heroAmount: { fontSize: 30, fontWeight: '800' },
  heroGrid: { flexDirection: 'row', gap: 10 },
  heroStat: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  heroStatLabel: { fontSize: 11, color: '#94A3B8' },
  heroStatVal: { fontSize: 14, fontWeight: '700', color: '#F8FAFC' },
  heroFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingTop: 10,
  },
  heroMeta: { fontSize: 11, color: '#CBD5E1', fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  catRow: { gap: 4 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { fontSize: 12, fontWeight: '700', color: '#334155' },
  catVal: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  barTrack: {
    height: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: { height: 7, backgroundColor: '#1D4ED8', borderRadius: 4 },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
  leaderBody: { flex: 1, gap: 2 },
  leaderName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  leaderMeta: { fontSize: 11, color: '#64748B' },
  trustBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  trustText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  tripRowBody: { flex: 1, gap: 2 },
  tripCode: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
  tripRoute: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  tripMeta: { fontSize: 12, color: '#64748B' },
  tripProfitWrap: { alignItems: 'flex-end', gap: 2 },
  tripProfit: { fontSize: 15, fontWeight: '800' },
  sheetLink: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15,23,42,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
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
    maxHeight: '85%',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  sheetBody: { gap: 12, paddingBottom: 16 },
  sheetRoute: { fontSize: 14, fontWeight: '700', color: '#334155' },
  sheetBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sheetLabel: { fontSize: 13, color: '#475569' },
  sheetVal: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  sheetTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 8,
    marginTop: 2,
  },
  sheetTotalLabel: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  sheetTotalVal: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  shareActions: { flexDirection: 'row', gap: 10 },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  shareBtnText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  pdfBtn: { backgroundColor: '#1D4ED8' },
  pdfBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
