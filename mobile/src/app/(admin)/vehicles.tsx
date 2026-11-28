import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  createVehicle,
  deleteVehicle,
  fetchVehicles,
  updateVehicle,
} from '@/services/api';
import { Vehicle } from '@/types/fleet';

function toISODate(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

function dueBadge(isoDate: string): {
  label: string;
  bg: string;
  fg: string;
} {
  const diffDays = Math.ceil(
    (new Date(isoDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 0) {
    return { label: 'Overdue', bg: '#FEE2E2', fg: '#991B1B' };
  }
  if (diffDays <= 15) {
    return { label: `In ${diffDays}d`, bg: '#FEF3C7', fg: '#92400E' };
  }
  return { label: toISODate(isoDate), bg: '#F1F5F9', fg: '#334155' };
}

export default function AdminVehiclesScreen() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [number, setNumber] = useState('');
  const [model, setModel] = useState('');
  const [avgKmPerL, setAvgKmPerL] = useState('');
  const [serviceDue, setServiceDue] = useState(addDaysISO(90));
  const [insuranceDue, setInsuranceDue] = useState(addDaysISO(365));
  const [saving, setSaving] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  const loadVehicles = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await fetchVehicles();
      setVehicles(list);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Could not load vehicles'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchVehicles()
      .then((list) => {
        if (active) setVehicles(list);
      })
      .catch((err: any) => {
        if (active) {
          Alert.alert(
            'Error',
            err?.response?.data?.error || 'Could not load vehicles'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreateModal = () => {
    setEditing(null);
    setNumber('');
    setModel('');
    setAvgKmPerL('4.5');
    setServiceDue(addDaysISO(90));
    setInsuranceDue(addDaysISO(365));
    setModalOpen(true);
  };

  const openEditModal = (v: Vehicle) => {
    setEditing(v);
    setNumber(v.number);
    setModel(v.model);
    setAvgKmPerL(String(v.avgKmPerL));
    setServiceDue(toISODate(v.serviceDue));
    setInsuranceDue(toISODate(v.insuranceDue));
    setModalOpen(true);
  };

  const handleSave = async () => {
    const cleanNum = number.toUpperCase().trim();
    const cleanModel = model.trim();
    const kmPerL = Number(avgKmPerL);

    if (
      !cleanNum ||
      !cleanModel ||
      !Number.isFinite(kmPerL) ||
      kmPerL <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(serviceDue) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(insuranceDue)
    ) {
      Alert.alert(
        'Invalid Fields',
        'Provide vehicle number, model, valid km/L, and YYYY-MM-DD due dates.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        number: cleanNum,
        model: cleanModel,
        avgKmPerL: kmPerL,
        serviceDue,
        insuranceDue,
      };

      if (editing) {
        const updated = await updateVehicle(editing.id, payload);
        setVehicles((prev) =>
          prev.map((v) => (v.id === updated.id ? updated : v))
        );
      } else {
        const created = await createVehicle(payload);
        setVehicles((prev) => [created, ...prev]);
      }

      setModalOpen(false);
    } catch (err: any) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.error || 'Could not save vehicle'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: Vehicle) => {
    Alert.alert('Delete Vehicle', `Remove ${v.number} (${v.model})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteVehicle(v.id);
            setVehicles((prev) => prev.filter((item) => item.id !== v.id));
            setModalOpen(false);
          } catch (err: any) {
            Alert.alert(
              'Error',
              err?.response?.data?.error || 'Could not delete vehicle'
            );
          }
        },
      },
    ]);
  };

  const copyVehicleNumber = async (num: string) => {
    await Clipboard.setStringAsync(num);
    setCopiedMsg(`Copied ${num}`);
    setTimeout(() => setCopiedMsg(null), 1800);
  };

  return (
    <View style={styles.container}>
      {copiedMsg ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{copiedMsg}</Text>
        </View>
      ) : null}

      <View style={styles.topBar}>
        <Text style={styles.countText}>
          {vehicles.length} {vehicles.length === 1 ? 'Vehicle' : 'Vehicles'}
        </Text>
        <Pressable style={styles.addBtn} onPress={openCreateModal}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add Vehicle</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <FlatList
          data={vehicles}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadVehicles(true)}
            />
          }
          contentContainerStyle={
            vehicles.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="bus-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No vehicles added</Text>
              <Text style={styles.emptySubtitle}>
                Add trucks with expected km/L mileage and service or insurance
                due dates.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const svc = dueBadge(item.serviceDue);
            const ins = dueBadge(item.insuranceDue);
            return (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.titleBlock}>
                    <Pressable
                      style={styles.numberRow}
                      onPress={() => copyVehicleNumber(item.number)}
                    >
                      <Text style={styles.vehicleNumber}>{item.number}</Text>
                      <Ionicons
                        name="copy-outline"
                        size={15}
                        color="#64748B"
                      />
                    </Pressable>
                    <Text style={styles.vehicleModel}>{item.model}</Text>
                  </View>

                  <Pressable
                    style={styles.editBtn}
                    onPress={() => openEditModal(item)}
                  >
                    <Ionicons
                      name="create-outline"
                      size={18}
                      color="#1D4ED8"
                    />
                    <Text style={styles.editBtnText}>Edit</Text>
                  </Pressable>
                </View>

                <View style={styles.metricsRow}>
                  <View style={styles.metricChip}>
                    <Text style={styles.metricLabel}>Avg Mileage</Text>
                    <Text style={styles.metricValue}>
                      {item.avgKmPerL} km/L
                    </Text>
                  </View>
                  <View
                    style={[styles.metricChip, { backgroundColor: svc.bg }]}
                  >
                    <Text style={styles.metricLabel}>Service Due</Text>
                    <Text style={[styles.metricValue, { color: svc.fg }]}>
                      {svc.label}
                    </Text>
                  </View>
                  <View
                    style={[styles.metricChip, { backgroundColor: ins.bg }]}
                  >
                    <Text style={styles.metricLabel}>Insurance Due</Text>
                    <Text style={[styles.metricValue, { color: ins.fg }]}>
                      {ins.label}
                    </Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editing ? 'Edit Vehicle' : 'Add Vehicle'}
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.formWrap}>
              <View style={styles.field}>
                <Text style={styles.label}>Registration Number</Text>
                <TextInput
                  style={styles.input}
                  value={number}
                  onChangeText={setNumber}
                  placeholder="e.g. MH12AB1234"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="characters"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Model</Text>
                <TextInput
                  style={styles.input}
                  value={model}
                  onChangeText={setModel}
                  placeholder="e.g. Tata Prima 5530"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Expected Average (km/L)</Text>
                <TextInput
                  style={styles.input}
                  value={avgKmPerL}
                  onChangeText={setAvgKmPerL}
                  placeholder="e.g. 4.5"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Service Due (YYYY-MM-DD)</Text>
                  <View style={styles.presets}>
                    <Pressable onPress={() => setServiceDue(addDaysISO(30))}>
                      <Text style={styles.presetText}>+30d</Text>
                    </Pressable>
                    <Pressable onPress={() => setServiceDue(addDaysISO(90))}>
                      <Text style={styles.presetText}>+90d</Text>
                    </Pressable>
                  </View>
                </View>
                <TextInput
                  style={styles.input}
                  value={serviceDue}
                  onChangeText={setServiceDue}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Insurance Due (YYYY-MM-DD)</Text>
                  <View style={styles.presets}>
                    <Pressable onPress={() => setInsuranceDue(addDaysISO(180))}>
                      <Text style={styles.presetText}>+6m</Text>
                    </Pressable>
                    <Pressable onPress={() => setInsuranceDue(addDaysISO(365))}>
                      <Text style={styles.presetText}>+1y</Text>
                    </Pressable>
                  </View>
                </View>
                <TextInput
                  style={styles.input}
                  value={insuranceDue}
                  onChangeText={setInsuranceDue}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <Pressable
                style={[styles.primaryBtn, saving && styles.disabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {editing ? 'Save Changes' : 'Add Vehicle'}
                  </Text>
                )}
              </Pressable>

              {editing ? (
                <Pressable
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(editing)}
                >
                  <Text style={styles.deleteBtnText}>Delete Vehicle</Text>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  toast: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    zIndex: 30,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  toastText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  countText: { fontSize: 14, fontWeight: '600', color: '#475569' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  listContent: { padding: 16, gap: 12 },
  emptyContainer: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyBox: { alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 14, color: '#64748B', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  titleBlock: { gap: 2 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vehicleNumber: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  vehicleModel: { fontSize: 13, color: '#64748B' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
  },
  editBtnText: { fontSize: 13, fontWeight: '600', color: '#1D4ED8' },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 8,
    gap: 2,
  },
  metricLabel: { fontSize: 10, fontWeight: '600', color: '#64748B' },
  metricValue: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 14,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  formWrap: { gap: 14, paddingBottom: 16 },
  field: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: { fontSize: 13, fontWeight: '600', color: '#334155' },
  presets: { flexDirection: 'row', gap: 12 },
  presetText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  deleteBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  deleteBtnText: { color: '#DC2626', fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.6 },
});
