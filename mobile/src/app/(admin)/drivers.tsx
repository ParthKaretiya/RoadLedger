import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Contacts from 'expo-contacts';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  createDriver,
  fetchDrivers,
  updateDriver,
} from '@/services/api';
import { DriverUser } from '@/types/fleet';

interface ContactOption {
  id: string;
  name: string;
  phone: string;
}

function generateTempPassword(): string {
  return `RL${Math.floor(1000 + Math.random() * 9000)}`;
}

function cleanPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, '').trim();
}

export default function AdminDriversScreen() {
  const [drivers, setDrivers] = useState<DriverUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState(generateTempPassword());
  const [saving, setSaving] = useState(false);

  const [contactPickerOpen, setContactPickerOpen] = useState(false);
  const [contactsList, setContactsList] = useState<ContactOption[]>([]);
  const [contactQuery, setContactQuery] = useState('');
  const [loadingContacts, setLoadingContacts] = useState(false);

  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    phone: string;
    password: string;
  } | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  const loadDrivers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const list = await fetchDrivers();
      setDrivers(list);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.response?.data?.error || 'Could not load drivers'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDrivers()
      .then((list) => {
        if (active) setDrivers(list);
      })
      .catch((err: any) => {
        if (active) {
          Alert.alert(
            'Error',
            err?.response?.data?.error || 'Could not load drivers'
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

  const openContactsPicker = async () => {
    setLoadingContacts(true);
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permission Required',
          'Contacts permission is needed to pick a driver.'
        );
        return;
      }

      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers],
      });

      const options: ContactOption[] = [];
      for (const c of data) {
        const firstNumber = c.phoneNumbers?.[0]?.number;
        if (!firstNumber) continue;
        const normalized = cleanPhone(firstNumber);
        if (!normalized) continue;
        options.push({
          id: c.id || `${c.name}-${normalized}`,
          name: c.name || 'Unnamed Contact',
          phone: normalized,
        });
      }

      options.sort((a, b) => a.name.localeCompare(b.name));
      setContactsList(options);
      setContactQuery('');
      setContactPickerOpen(true);
    } catch (err: any) {
      Alert.alert('Contacts Error', err?.message || 'Unable to read contacts');
    } finally {
      setLoadingContacts(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = contactQuery.trim().toLowerCase();
    if (!q) return contactsList;
    return contactsList.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [contactsList, contactQuery]);

  const handleCreateDriver = async () => {
    const cleanName = name.trim();
    const cleanedPhone = cleanPhone(phone);
    if (!cleanName || !cleanedPhone || password.length < 4) {
      Alert.alert(
        'Missing Info',
        'Enter a valid driver name, phone number, and password (min 4 characters).'
      );
      return;
    }

    setSaving(true);
    try {
      const created = await createDriver({
        name: cleanName,
        phone: cleanedPhone,
        password,
      });
      setDrivers((prev) => [created, ...prev]);
      setAddOpen(false);
      setCreatedCredentials({
        name: created.name,
        phone: created.phone,
        password,
      });
      setName('');
      setPhone('');
      setPassword(generateTempPassword());
    } catch (err: any) {
      Alert.alert(
        'Could Not Add Driver',
        err?.response?.data?.error || 'Failed to create driver account'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (driver: DriverUser) => {
    try {
      const updated = await updateDriver(driver.id, {
        isActive: !driver.isActive,
      });
      setDrivers((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    } catch (err: any) {
      Alert.alert(
        'Update Failed',
        err?.response?.data?.error || 'Could not update driver status'
      );
    }
  };

  const copyText = async (value: string, label: string) => {
    await Clipboard.setStringAsync(value);
    setCopiedBanner(label);
    setTimeout(() => setCopiedBanner(null), 2000);
  };

  const shareCredentials = async (creds: {
    name: string;
    phone: string;
    password: string;
  }) => {
    const message = [
      `RoadLedger Driver Login`,
      `Name: ${creds.name}`,
      `Phone: ${creds.phone}`,
      `Temporary Password: ${creds.password}`,
      `Open the RoadLedger app and sign in with these details.`,
    ].join('\n');

    await Share.share({ message, title: 'RoadLedger Driver Login' });
  };

  return (
    <View style={styles.container}>
      {copiedBanner ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{copiedBanner}</Text>
        </View>
      ) : null}

      <View style={styles.topBar}>
        <Text style={styles.countText}>
          {drivers.length} {drivers.length === 1 ? 'Driver' : 'Drivers'}
        </Text>
        <Pressable
          style={styles.addBtn}
          onPress={() => {
            setPassword(generateTempPassword());
            setContactPickerOpen(false);
            setAddOpen(true);
          }}
        >
          <Ionicons name="person-add-outline" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Add Driver</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <FlatList
          data={drivers}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadDrivers(true)}
            />
          }
          contentContainerStyle={
            drivers.length === 0 ? styles.emptyContainer : styles.listContent
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No drivers yet</Text>
              <Text style={styles.emptySubtitle}>
                Tap Add Driver to import a driver from your phone contacts and
                issue login credentials.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardTitleWrap}>
                  <Text style={styles.driverName}>{item.name}</Text>
                  <Pressable
                    style={styles.phoneRow}
                    onPress={() => copyText(item.phone, 'Phone copied')}
                  >
                    <Text style={styles.driverPhone}>{item.phone}</Text>
                    <Ionicons name="copy-outline" size={14} color="#64748B" />
                  </Pressable>
                </View>

                <Pressable
                  style={[
                    styles.statusPill,
                    item.isActive ? styles.activePill : styles.inactivePill,
                  ]}
                  onPress={() => handleToggleActive(item)}
                >
                  <Text
                    style={[
                      styles.statusText,
                      item.isActive ? styles.activeText : styles.inactiveText,
                    ]}
                  >
                    {item.isActive ? 'Active' : 'Disabled'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.licenseBadge}>
                  <Ionicons
                    name={
                      item.licensePhotoUrl
                        ? 'checkmark-circle'
                        : 'alert-circle-outline'
                    }
                    size={15}
                    color={item.licensePhotoUrl ? '#059669' : '#D97706'}
                  />
                  <Text style={styles.licenseText}>
                    {item.licensePhotoUrl
                      ? 'License uploaded'
                      : 'License pending'}
                  </Text>
                </View>
              </View>
            </View>
          )}
        />
      )}

      {/* Add Driver Modal */}
      <Modal
        visible={addOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAddOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {contactPickerOpen ? 'Pick from Contacts' : 'New Driver'}
              </Text>
              <Pressable onPress={() => setAddOpen(false)}>
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>

            {contactPickerOpen ? (
              <View style={styles.pickerWrap}>
                <TextInput
                  style={styles.input}
                  value={contactQuery}
                  onChangeText={setContactQuery}
                  placeholder="Search contact name or phone..."
                  placeholderTextColor="#94A3B8"
                />
                <FlatList
                  data={filteredContacts}
                  keyExtractor={(c) => c.id}
                  style={styles.contactList}
                  ListEmptyComponent={
                    <Text style={styles.emptySubtitle}>
                      No contacts with phone numbers found.
                    </Text>
                  }
                  renderItem={({ item }) => (
                    <Pressable
                      style={styles.contactItem}
                      onPress={() => {
                        setName(item.name);
                        setPhone(item.phone);
                        setContactPickerOpen(false);
                      }}
                    >
                      <Text style={styles.contactName}>{item.name}</Text>
                      <Text style={styles.contactPhone}>{item.phone}</Text>
                    </Pressable>
                  )}
                />
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => setContactPickerOpen(false)}
                >
                  <Text style={styles.secondaryBtnText}>Back to Form</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.formWrap}>
                <Pressable
                  style={styles.contactsBtn}
                  onPress={openContactsPicker}
                  disabled={loadingContacts}
                >
                  {loadingContacts ? (
                    <ActivityIndicator size="small" color="#1D4ED8" />
                  ) : (
                    <Ionicons
                      name="person-circle-outline"
                      size={20}
                      color="#1D4ED8"
                    />
                  )}
                  <Text style={styles.contactsBtnText}>
                    Pick from Phone Contacts
                  </Text>
                </Pressable>

                <View style={styles.field}>
                  <Text style={styles.label}>Driver Name</Text>
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={setName}
                    placeholder="e.g. Rajesh Kumar"
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Phone Number</Text>
                  <TextInput
                    style={styles.input}
                    value={phone}
                    onChangeText={setPhone}
                    placeholder="e.g. 9876543210"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                  />
                </View>

                <View style={styles.field}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Temporary Password</Text>
                    <Pressable
                      onPress={() => setPassword(generateTempPassword())}
                    >
                      <Text style={styles.linkText}>Generate</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Min 4 characters"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                  />
                </View>

                <Pressable
                  style={[styles.primaryBtn, saving && styles.disabled]}
                  onPress={handleCreateDriver}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Create Driver</Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Share Credentials Modal */}
      <Modal
        visible={!!createdCredentials}
        animationType="fade"
        transparent
        onRequestClose={() => setCreatedCredentials(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Driver Account Created</Text>
              <Pressable onPress={() => setCreatedCredentials(null)}>
                <Ionicons name="close" size={24} color="#475569" />
              </Pressable>
            </View>

            {createdCredentials ? (
              <View style={styles.formWrap}>
                <View style={styles.credBox}>
                  <Text style={styles.credLine}>
                    Name: {createdCredentials.name}
                  </Text>
                  <Text style={styles.credLine}>
                    Phone: {createdCredentials.phone}
                  </Text>
                  <Text style={styles.credLine}>
                    Password: {createdCredentials.password}
                  </Text>
                </View>

                <View style={styles.shareRow}>
                  <Pressable
                    style={[styles.secondaryBtn, styles.flexBtn]}
                    onPress={() =>
                      copyText(
                        `RoadLedger Login\nPhone: ${createdCredentials.phone}\nPassword: ${createdCredentials.password}`,
                        'Login details copied'
                      )
                    }
                  >
                    <Ionicons name="copy-outline" size={18} color="#1E293B" />
                    <Text style={styles.secondaryBtnText}>Copy</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.primaryBtn, styles.flexBtn]}
                    onPress={() => shareCredentials(createdCredentials)}
                  >
                    <Ionicons name="share-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Share</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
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
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  cardTitleWrap: { gap: 4 },
  driverName: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  driverPhone: { fontSize: 14, color: '#475569' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  activePill: { backgroundColor: '#DCFCE7' },
  inactivePill: { backgroundColor: '#FEE2E2' },
  statusText: { fontSize: 12, fontWeight: '700' },
  activeText: { color: '#166534' },
  inactiveText: { color: '#991B1B' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between' },
  licenseBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  licenseText: { fontSize: 12, color: '#475569', fontWeight: '500' },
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
    gap: 16,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  formWrap: { gap: 14 },
  contactsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  contactsBtnText: { fontSize: 14, fontWeight: '600', color: '#1D4ED8' },
  field: { gap: 6 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: { fontSize: 13, fontWeight: '600', color: '#334155' },
  linkText: { fontSize: 13, fontWeight: '600', color: '#1D4ED8' },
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
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1D4ED8',
    paddingVertical: 13,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1F5F9',
    paddingVertical: 12,
    borderRadius: 10,
  },
  secondaryBtnText: { color: '#1E293B', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  pickerWrap: { gap: 12 },
  contactList: { maxHeight: 300 },
  contactItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 2,
  },
  contactName: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  contactPhone: { fontSize: 13, color: '#64748B' },
  credBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  credLine: { fontSize: 14, fontWeight: '600', color: '#0F172A' },
  shareRow: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
});
