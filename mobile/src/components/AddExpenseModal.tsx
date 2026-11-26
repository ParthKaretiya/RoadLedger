import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { addTripExpense } from '@/services/api';
import {
  Expense,
  ExpenseType,
  FleetAlert,
  PaymentMode,
  TripWallet,
} from '@/types/fleet';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';

const EXPENSE_CATEGORIES: { key: ExpenseType; label: string }[] = [
  { key: 'petrol', label: 'Petrol' },
  { key: 'toll', label: 'Toll' },
  { key: 'food', label: 'Food' },
  { key: 'repair', label: 'Repair' },
  { key: 'other', label: 'Other' },
];

const PAYMENT_OPTIONS: { key: PaymentMode; label: string }[] = [
  { key: 'cash_advance', label: 'Cash Advance' },
  { key: 'fastag', label: 'FASTag' },
  { key: 'owner_paid', label: 'Owner Paid' },
];

interface AddExpenseModalProps {
  visible: boolean;
  tripId: string | null;
  tripCode?: string;
  onClose: () => void;
  onCreated: (result: {
    expense: Expense;
    wallet: TripWallet;
    alerts: FleetAlert[];
  }) => void;
}

export function AddExpenseModal({
  visible,
  tripId,
  tripCode,
  onClose,
  onCreated,
}: AddExpenseModalProps) {
  const [type, setType] = useState<ExpenseType>('petrol');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('cash_advance');
  const [amount, setAmount] = useState('');
  const [litres, setLitres] = useState('');
  const [note, setNote] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [gps, setGps] = useState<{
    lat: number;
    lng: number;
    accuracy: number | null;
  } | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [simulateOffRoute, setSimulateOffRoute] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;

    const tagLocation = async () => {
      setLocLoading(true);
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== 'granted' || cancelled) return;

        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;

        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
        });
      } catch {
        // Fallback if GPS unavailable indoors
      } finally {
        if (!cancelled) setLocLoading(false);
      }
    };

    tagLocation();
    return () => {
      cancelled = true;
    };
  }, [visible]);

  const resetForm = () => {
    setAmount('');
    setLitres('');
    setNote('');
    setReceiptUri(null);
    setSimulateOffRoute(false);
  };

  const handleSubmit = async () => {
    if (!tripId) return;

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid expense amount.');
      return;
    }

    const lit = type === 'petrol' ? Number(litres) : null;
    if (type === 'petrol' && (!Number.isFinite(lit) || (lit ?? 0) <= 0)) {
      Alert.alert('Litres Required', 'Enter litres of fuel for petrol bills.');
      return;
    }

    if (!receiptUri) {
      Alert.alert('Receipt Required', 'Capture a receipt photo first.');
      return;
    }

    // Use real GPS, or Pune fallback if indoors without GPS; offset +0.40 deg (~42 km) when demo switch is on
    const baseLat = gps?.lat ?? 18.5204;
    const baseLng = gps?.lng ?? 73.8567;
    const taggedLat = baseLat;
    const taggedLng = simulateOffRoute ? baseLng + 0.4 : baseLng;

    setSubmitting(true);
    try {
      const res = await addTripExpense(tripId, {
        type,
        amount: amt,
        litres: lit,
        paymentMode,
        note: note.trim(),
        receiptUri,
        lat: taggedLat,
        lng: taggedLng,
        accuracy: gps?.accuracy ?? 12,
      });

      onCreated(res);
      resetForm();
      onClose();

      if (res.alerts.length > 0) {
        Alert.alert(
          'Expense Saved with Flag',
          res.alerts.map((a) => a.message).join('\n')
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.error || 'Could not log expense'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              Add Expense {tripCode ? `· ${tripCode}` : ''}
            </Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={24} color="#475569" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.label}>Category</Text>
            <View style={styles.chipRow}>
              {EXPENSE_CATEGORIES.map((c) => (
                <Pressable
                  key={c.key}
                  style={[
                    styles.chip,
                    type === c.key && styles.chipActive,
                  ]}
                  onPress={() => setType(c.key)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      type === c.key && styles.chipTextActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.row}>
              <View style={[styles.field, styles.half]}>
                <Text style={styles.label}>Amount (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={amount}
                  onChangeText={setAmount}
                  placeholder="e.g. 2500"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                />
              </View>

              {type === 'petrol' ? (
                <View style={[styles.field, styles.half]}>
                  <Text style={styles.label}>Fuel (Litres)</Text>
                  <TextInput
                    style={styles.input}
                    value={litres}
                    onChangeText={setLitres}
                    placeholder="e.g. 26.5"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                  />
                </View>
              ) : null}
            </View>

            <Text style={styles.label}>Paid From</Text>
            <View style={styles.chipRow}>
              {PAYMENT_OPTIONS.map((p) => (
                <Pressable
                  key={p.key}
                  style={[
                    styles.chip,
                    paymentMode === p.key && styles.chipActive,
                  ]}
                  onPress={() => setPaymentMode(p.key)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      paymentMode === p.key && styles.chipTextActive,
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Note (Optional)</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder="Pump name, toll plaza, etc."
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.gpsBox}>
              <Ionicons name="location-outline" size={18} color="#059669" />
              <Text style={styles.gpsText}>
                {locLoading
                  ? 'Tagging GPS coordinates...'
                  : gps
                    ? `Tagged: ${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)} (±${Math.round(gps.accuracy || 0)}m)`
                    : 'GPS fix unavailable — fallback coordinates ready'}
              </Text>
            </View>

            {type === 'petrol' ? (
              <View style={styles.simRow}>
                <View style={styles.simTextWrap}>
                  <Text style={styles.simTitle}>
                    Demo: Off-Route Pump (+40 km)
                  </Text>
                  <Text style={styles.simHint}>
                    Simulates capturing a petrol bill 40 km away from route
                  </Text>
                </View>
                <Switch
                  value={simulateOffRoute}
                  onValueChange={setSimulateOffRoute}
                />
              </View>
            ) : null}

            <Text style={styles.label}>Receipt Photo</Text>
            {receiptUri ? (
              <Pressable onPress={() => setCameraOpen(true)}>
                <Image
                  source={{ uri: receiptUri }}
                  style={styles.previewImg}
                  resizeMode="cover"
                />
                <Text style={styles.retakeHint}>Tap photo to retake</Text>
              </Pressable>
            ) : (
              <Pressable
                style={styles.cameraBtn}
                onPress={() => setCameraOpen(true)}
              >
                <Ionicons name="camera-outline" size={22} color="#059669" />
                <Text style={styles.cameraBtnText}>Capture Receipt Photo</Text>
              </Pressable>
            )}

            <Pressable
              style={[styles.submitBtn, submitting && styles.disabled]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>Save Expense</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </View>

      <CameraCaptureModal
        visible={cameraOpen}
        title="Capture Receipt"
        onClose={() => setCameraOpen(false)}
        onCapture={(uri) => setReceiptUri(uri)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '90%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  body: { gap: 12, paddingBottom: 16 },
  label: { fontSize: 12, fontWeight: '600', color: '#475569' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  chipActive: { backgroundColor: '#059669' },
  chipText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  row: { flexDirection: 'row', gap: 10 },
  field: { gap: 5 },
  half: { flex: 1 },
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
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    padding: 10,
    borderRadius: 10,
  },
  gpsText: { fontSize: 12, color: '#065F46', flex: 1, fontWeight: '500' },
  simRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
  },
  simTextWrap: { flex: 1, paddingRight: 8 },
  simTitle: { fontSize: 12, fontWeight: '700', color: '#92400E' },
  simHint: { fontSize: 11, color: '#B45309' },
  cameraBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
  },
  cameraBtnText: { fontSize: 14, fontWeight: '700', color: '#059669' },
  previewImg: {
    width: '100%',
    height: 150,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  retakeHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  submitBtn: {
    backgroundColor: '#059669',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
