import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import {
  createTrip,
  fetchActiveTrips,
  fetchDrivers,
  fetchRoadRoute,
  fetchVehicles,
  searchPlaces,
} from '@/services/api';
import {
  ActiveTripSummary,
  DriverUser,
  GeoPlace,
  GeoRouteResult,
  Vehicle,
} from '@/types/fleet';

function formatEta(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export default function CreateTripScreen() {
  const router = useRouter();

  const [drivers, setDrivers] = useState<DriverUser[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [busyDriverMap, setBusyDriverMap] = useState<Record<string, string>>({});
  const [busyVehicleMap, setBusyVehicleMap] = useState<Record<string, string>>(
    {}
  );
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [fromAddress, setFromAddress] = useState('');
  const [fromLat, setFromLat] = useState('');
  const [fromLng, setFromLng] = useState('');
  const [fromSuggestions, setFromSuggestions] = useState<GeoPlace[]>([]);
  const [searchingFrom, setSearchingFrom] = useState(false);
  const [locatingFrom, setLocatingFrom] = useState(false);

  const [toAddress, setToAddress] = useState('');
  const [toLat, setToLat] = useState('');
  const [toLng, setToLng] = useState('');
  const [toSuggestions, setToSuggestions] = useState<GeoPlace[]>([]);
  const [searchingTo, setSearchingTo] = useState(false);

  const [showRawCoords, setShowRawCoords] = useState(false);
  const [routeEstimate, setRouteEstimate] = useState<GeoRouteResult | null>(
    null
  );
  const [estimatingRoute, setEstimatingRoute] = useState(false);

  const [loadDescription, setLoadDescription] = useState('');
  const [deadline, setDeadline] = useState('');

  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  const [freight, setFreight] = useState('');
  const [advance, setAdvance] = useState('');
  const [driverPay, setDriverPay] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      Promise.all([fetchDrivers(), fetchVehicles(), fetchActiveTrips()])
        .then(
          ([dList, vList, activeTrips]: [
            DriverUser[],
            Vehicle[],
            ActiveTripSummary[],
          ]) => {
            if (!active) return;
            const activeDrivers = dList.filter((d) => d.isActive !== false);
            const activeVehicles = vList.filter((v) => v.isActive !== false);

            const nextBusyDrivers: Record<string, string> = {};
            const nextBusyVehicles: Record<string, string> = {};
            for (const t of activeTrips) {
              if (t.driver?.id) nextBusyDrivers[t.driver.id] = t.tripCode;
              if (t.vehicle?.id) nextBusyVehicles[t.vehicle.id] = t.tripCode;
            }

            // Show available drivers/vehicles first
            activeDrivers.sort(
              (a, b) =>
                Number(Boolean(nextBusyDrivers[a.id])) -
                Number(Boolean(nextBusyDrivers[b.id]))
            );
            activeVehicles.sort(
              (a, b) =>
                Number(Boolean(nextBusyVehicles[a.id])) -
                Number(Boolean(nextBusyVehicles[b.id]))
            );

            setDrivers(activeDrivers);
            setVehicles(activeVehicles);
            setBusyDriverMap(nextBusyDrivers);
            setBusyVehicleMap(nextBusyVehicles);

            const firstFreeDriver = activeDrivers.find(
              (d) => !nextBusyDrivers[d.id]
            );
            const firstFreeVehicle = activeVehicles.find(
              (v) => !nextBusyVehicles[v.id]
            );
            setSelectedDriverId((prev) =>
              prev && !nextBusyDrivers[prev] ? prev : firstFreeDriver?.id || ''
            );
            setSelectedVehicleId((prev) =>
              prev && !nextBusyVehicles[prev]
                ? prev
                : firstFreeVehicle?.id || ''
            );
          }
        )
        .catch((err: any) => {
          if (active) {
            Alert.alert(
              'Error',
              err?.response?.data?.error ||
                'Could not load drivers or vehicles'
            );
          }
        })
        .finally(() => {
          if (active) setLoadingOptions(false);
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const coordsValid =
    Boolean(fromLat && fromLng && toLat && toLng) &&
    Number.isFinite(Number(fromLat)) &&
    Number.isFinite(Number(fromLng)) &&
    Number.isFinite(Number(toLat)) &&
    Number.isFinite(Number(toLng));

  // Automatically compute real road distance whenever both coordinates are set
  useEffect(() => {
    if (!coordsValid) return;

    const fLat = Number(fromLat);
    const fLng = Number(fromLng);
    const tLat = Number(toLat);
    const tLng = Number(toLng);

    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setEstimatingRoute(true);
      try {
        const res = await fetchRoadRoute(fLat, fLng, tLat, tLng);
        if (!cancelled) setRouteEstimate(res);
      } catch {
        if (!cancelled) setRouteEstimate(null);
      } finally {
        if (!cancelled) setEstimatingRoute(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [coordsValid, fromLat, fromLng, toLat, toLng]);

  const handleUseCurrentGps = async () => {
    setLocatingFrom(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert(
          'Permission Needed',
          'Allow location permission to use your current GPS position as pickup.'
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const latStr = pos.coords.latitude.toFixed(6);
      const lngStr = pos.coords.longitude.toFixed(6);
      setFromLat(latStr);
      setFromLng(lngStr);
      setFromSuggestions([]);

      const geo = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      }).catch(() => []);
      const first = geo?.[0];
      const parts = [first?.name, first?.city, first?.region].filter(Boolean);
      setFromAddress(
        parts.length > 0 ? parts.join(', ') : `GPS (${latStr}, ${lngStr})`
      );
    } catch {
      Alert.alert('GPS Error', 'Could not read current device location.');
    } finally {
      setLocatingFrom(false);
    }
  };

  const handleFindPlace = async (target: 'from' | 'to') => {
    const query = (target === 'from' ? fromAddress : toAddress).trim();
    if (query.length < 2) {
      Alert.alert('Enter Place', 'Type at least 2 characters to search.');
      return;
    }

    if (target === 'from') setSearchingFrom(true);
    else setSearchingTo(true);

    try {
      const places = await searchPlaces(query);
      if (target === 'from') {
        setFromSuggestions(places);
      } else {
        setToSuggestions(places);
      }
      if (places.length === 0) {
        Alert.alert('No Matches', `No places found for "${query}".`);
      }
    } catch (err: any) {
      Alert.alert(
        'Lookup Error',
        err?.response?.data?.error || 'Could not search places right now.'
      );
    } finally {
      if (target === 'from') setSearchingFrom(false);
      else setSearchingTo(false);
    }
  };

  const selectSuggestion = (target: 'from' | 'to', place: GeoPlace) => {
    if (target === 'from') {
      setFromAddress(place.shortLabel);
      setFromLat(String(place.lat));
      setFromLng(String(place.lng));
      setFromSuggestions([]);
    } else {
      setToAddress(place.shortLabel);
      setToLat(String(place.lat));
      setToLng(String(place.lng));
      setToSuggestions([]);
    }
  };

  const applySampleRoute = () => {
    setFromAddress('Chakan MIDC, Pune');
    setFromLat('18.7606');
    setFromLng('73.8636');
    setFromSuggestions([]);
    setToAddress('JNPT Port Yard, Navi Mumbai');
    setToLat('18.9499');
    setToLng('72.9512');
    setToSuggestions([]);
    setLoadDescription('Auto Parts - 14 Ton');
    setFreight('18500');
    setAdvance('5000');
    setDriverPay('3000');
  };

  const handleSubmit = async () => {
    if (!fromAddress.trim() || !toAddress.trim()) {
      Alert.alert('Missing Route', 'Enter both pickup and drop locations.');
      return;
    }
    if (!selectedDriverId || !selectedVehicleId) {
      Alert.alert('Missing Assignment', 'Select both a driver and a vehicle.');
      return;
    }

    const freightNum = Number(freight);
    const advanceNum = Number(advance || 0);
    const driverPayNum = Number(driverPay || 0);

    if (
      !Number.isFinite(freightNum) ||
      freightNum < 0 ||
      !Number.isFinite(advanceNum) ||
      advanceNum < 0 ||
      !Number.isFinite(driverPayNum) ||
      driverPayNum < 0
    ) {
      Alert.alert('Invalid Amounts', 'Enter valid non-negative numbers.');
      return;
    }

    setSubmitting(true);
    try {
      await createTrip({
        from: {
          address: fromAddress.trim(),
          lat: fromLat ? Number(fromLat) : null,
          lng: fromLng ? Number(fromLng) : null,
        },
        to: {
          address: toAddress.trim(),
          lat: toLat ? Number(toLat) : null,
          lng: toLng ? Number(toLng) : null,
        },
        loadDescription: loadDescription.trim(),
        deadline: deadline.trim() || null,
        driverId: selectedDriverId,
        vehicleId: selectedVehicleId,
        freight: freightNum,
        advance: advanceNum,
        driverPay: driverPayNum,
        plannedDistanceKm: routeEstimate?.distanceKm ?? null,
        plannedDurationMinutes: routeEstimate?.durationMinutes ?? null,
        plannedPath: routeEstimate?.path ?? [],
      });

      router.back();
    } catch (err: any) {
      Alert.alert(
        'Could Not Assign Trip',
        err?.response?.data?.error || 'Failed to create trip'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingOptions) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  const estimatedGross = (Number(freight) || 0) - (Number(driverPay) || 0);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>Route Details</Text>
        <Pressable onPress={applySampleRoute}>
          <Text style={styles.sampleLink}>Fill Demo Route</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Pickup Location</Text>
            <View style={styles.pickupMetaRow}>
              {fromLat && fromLng ? (
                <Text style={styles.pinnedBadge}>
                  Pinned ({Number(fromLat).toFixed(3)},{' '}
                  {Number(fromLng).toFixed(3)})
                </Text>
              ) : null}
              <Pressable
                style={styles.gpsBtn}
                onPress={handleUseCurrentGps}
                disabled={locatingFrom}
              >
                <Ionicons name="locate" size={12} color="#059669" />
                <Text style={styles.gpsBtnText}>
                  {locatingFrom ? 'Locating...' : 'Use My GPS'}
                </Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={fromAddress}
              onChangeText={(txt) => {
                setFromAddress(txt);
                setFromLat('');
                setFromLng('');
                setRouteEstimate(null);
              }}
              placeholder="Type city or hub (e.g. Chakan Pune)"
              placeholderTextColor="#94A3B8"
              returnKeyType="search"
              onSubmitEditing={() => handleFindPlace('from')}
            />
            <Pressable
              style={styles.findBtn}
              onPress={() => handleFindPlace('from')}
              disabled={searchingFrom}
            >
              {searchingFrom ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="search" size={14} color="#FFFFFF" />
                  <Text style={styles.findBtnText}>Find</Text>
                </>
              )}
            </Pressable>
          </View>

          {fromSuggestions.length > 0 ? (
            <View style={styles.dropdown}>
              {fromSuggestions.map((place, idx) => (
                <Pressable
                  key={`${place.lat}-${place.lng}-${idx}`}
                  style={styles.dropdownItem}
                  onPress={() => selectSuggestion('from', place)}
                >
                  <Ionicons name="location-outline" size={16} color="#1D4ED8" />
                  <View style={styles.dropdownTextWrap}>
                    <Text style={styles.dropdownTitle} numberOfLines={1}>
                      {place.shortLabel}
                    </Text>
                    <Text style={styles.dropdownSub} numberOfLines={1}>
                      {place.label}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Drop Location</Text>
            {toLat && toLng ? (
              <Text style={styles.pinnedBadge}>
                Pinned ({Number(toLat).toFixed(3)}, {Number(toLng).toFixed(3)})
              </Text>
            ) : null}
          </View>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.searchInput}
              value={toAddress}
              onChangeText={(txt) => {
                setToAddress(txt);
                setToLat('');
                setToLng('');
                setRouteEstimate(null);
              }}
              placeholder="Type city or port (e.g. JNPT Mumbai)"
              placeholderTextColor="#94A3B8"
              returnKeyType="search"
              onSubmitEditing={() => handleFindPlace('to')}
            />
            <Pressable
              style={styles.findBtn}
              onPress={() => handleFindPlace('to')}
              disabled={searchingTo}
            >
              {searchingTo ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="search" size={14} color="#FFFFFF" />
                  <Text style={styles.findBtnText}>Find</Text>
                </>
              )}
            </Pressable>
          </View>

          {toSuggestions.length > 0 ? (
            <View style={styles.dropdown}>
              {toSuggestions.map((place, idx) => (
                <Pressable
                  key={`${place.lat}-${place.lng}-${idx}`}
                  style={styles.dropdownItem}
                  onPress={() => selectSuggestion('to', place)}
                >
                  <Ionicons name="flag-outline" size={16} color="#059669" />
                  <View style={styles.dropdownTextWrap}>
                    <Text style={styles.dropdownTitle} numberOfLines={1}>
                      {place.shortLabel}
                    </Text>
                    <Text style={styles.dropdownSub} numberOfLines={1}>
                      {place.label}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {estimatingRoute ? (
          <View style={styles.routeBanner}>
            <ActivityIndicator size="small" color="#F59E0B" />
            <Text style={styles.routeBannerSub}>
              Calculating real road distance...
            </Text>
          </View>
        ) : coordsValid && routeEstimate ? (
          <View style={styles.routeBanner}>
            <View style={styles.routeBannerTop}>
              <Ionicons name="navigate" size={16} color="#10B981" />
              <Text style={styles.routeBannerTitle}>
                Road Distance: {routeEstimate.distanceKm} km · Est.{' '}
                {formatEta(routeEstimate.durationMinutes)}
              </Text>
            </View>
            <Text style={styles.routeBannerSub}>
              {routeEstimate.source === 'osrm'
                ? `Highway route via OSRM (straight line: ${routeEstimate.straightKm} km)`
                : 'Estimated via straight-line distance'}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => setShowRawCoords((prev) => !prev)}
          style={styles.coordToggle}
        >
          <Text style={styles.coordToggleText}>
            {showRawCoords
              ? 'Hide Manual Coordinates ▲'
              : 'Enter / Edit Coordinates Manually ▼'}
          </Text>
        </Pressable>

        {showRawCoords ? (
          <View style={styles.rawCoordsWrap}>
            <View style={styles.coordRow}>
              <TextInput
                style={[styles.input, styles.half]}
                value={fromLat}
                onChangeText={setFromLat}
                placeholder="Pickup Lat"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, styles.half]}
                value={fromLng}
                onChangeText={setFromLng}
                placeholder="Pickup Lng"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
            </View>
            <View style={styles.coordRow}>
              <TextInput
                style={[styles.input, styles.half]}
                value={toLat}
                onChangeText={setToLat}
                placeholder="Drop Lat"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
              <TextInput
                style={[styles.input, styles.half]}
                value={toLng}
                onChangeText={setToLng}
                placeholder="Drop Lng"
                placeholderTextColor="#94A3B8"
                keyboardType="numeric"
              />
            </View>
          </View>
        ) : null}

        <View style={styles.field}>
          <Text style={styles.label}>Load Description (Optional)</Text>
          <TextInput
            style={styles.input}
            value={loadDescription}
            onChangeText={setLoadDescription}
            placeholder="e.g. Steel Coils - 18T"
            placeholderTextColor="#94A3B8"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Deadline YYYY-MM-DD (Optional)</Text>
          <TextInput
            style={styles.input}
            value={deadline}
            onChangeText={setDeadline}
            placeholder="e.g. 2026-12-01"
            placeholderTextColor="#94A3B8"
          />
        </View>
      </View>

      <Text style={styles.sectionTitle}>Assign Driver</Text>
      <View style={styles.chipGrid}>
        {drivers.length === 0 ? (
          <Text style={styles.warnText}>
            No active drivers found. Add a driver in the Drivers tab first.
          </Text>
        ) : (
          drivers.map((d) => {
            const busyCode = busyDriverMap[d.id];
            const isBusy = Boolean(busyCode);
            const isSelected = selectedDriverId === d.id && !isBusy;
            return (
              <Pressable
                key={d.id}
                style={[
                  styles.selectChip,
                  isSelected && styles.selectChipActive,
                  isBusy && styles.selectChipDisabled,
                ]}
                onPress={() => {
                  if (isBusy) {
                    Alert.alert(
                      'Driver Currently Busy',
                      `${d.name} is assigned to active trip ${busyCode}. Complete/settle that trip first, or select another driver.`
                    );
                    return;
                  }
                  setSelectedDriverId(d.id);
                }}
              >
                <Text
                  style={[
                    styles.selectChipText,
                    isSelected && styles.selectChipTextActive,
                    isBusy && styles.selectChipTextDisabled,
                  ]}
                >
                  {d.name} ({d.phone})
                  {busyCode ? ` · Busy (${busyCode})` : ''}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>
      {drivers.length > 0 && drivers.every((d) => Boolean(busyDriverMap[d.id])) ? (
        <Text style={styles.warnText}>
          All drivers are on active trips. Complete/settle a trip or add another driver in the Drivers tab.
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>Assign Vehicle</Text>
      <View style={styles.chipGrid}>
        {vehicles.length === 0 ? (
          <Text style={styles.warnText}>
            No active vehicles found. Add a vehicle in the Vehicles tab first.
          </Text>
        ) : (
          vehicles.map((v) => {
            const busyCode = busyVehicleMap[v.id];
            const isBusy = Boolean(busyCode);
            const isSelected = selectedVehicleId === v.id && !isBusy;
            return (
              <Pressable
                key={v.id}
                style={[
                  styles.selectChip,
                  isSelected && styles.selectChipActive,
                  isBusy && styles.selectChipDisabled,
                ]}
                onPress={() => {
                  if (isBusy) {
                    Alert.alert(
                      'Vehicle Currently Busy',
                      `${v.number} is assigned to active trip ${busyCode}. Complete/settle that trip first, or select another vehicle.`
                    );
                    return;
                  }
                  setSelectedVehicleId(v.id);
                }}
              >
                <Text
                  style={[
                    styles.selectChipText,
                    isSelected && styles.selectChipTextActive,
                    isBusy && styles.selectChipTextDisabled,
                  ]}
                >
                  {v.number} · {v.model}
                  {busyCode ? ` · Busy (${busyCode})` : ''}
                </Text>
              </Pressable>
            );
          })
        )}
      </View>
      {vehicles.length > 0 &&
      vehicles.every((v) => Boolean(busyVehicleMap[v.id])) ? (
        <Text style={styles.warnText}>
          All vehicles are on active trips. Complete/settle a trip or add another vehicle in the Vehicles tab.
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>Trip Financials (₹)</Text>
      <View style={styles.card}>
        <View style={styles.field}>
          <Text style={styles.label}>Freight Amount (Revenue)</Text>
          <TextInput
            style={styles.input}
            value={freight}
            onChangeText={setFreight}
            placeholder="e.g. 18500"
            placeholderTextColor="#94A3B8"
            keyboardType="numeric"
          />
        </View>

        <View style={styles.coordRow}>
          <View style={[styles.field, styles.half]}>
            <Text style={styles.label}>Cash Advance</Text>
            <TextInput
              style={styles.input}
              value={advance}
              onChangeText={setAdvance}
              placeholder="e.g. 5000"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
            />
          </View>

          <View style={[styles.field, styles.half]}>
            <Text style={styles.label}>Driver Pay</Text>
            <TextInput
              style={styles.input}
              value={driverPay}
              onChangeText={setDriverPay}
              placeholder="e.g. 3000"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
            />
          </View>
        </View>

        <Text style={styles.marginHint}>
          Pre-expense margin (Freight - Driver Pay): ₹{estimatedGross}
        </Text>
      </View>

      <Pressable
        style={[styles.submitBtn, submitting && styles.disabled]}
        onPress={handleSubmit}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.submitText}>Assign Trip</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, gap: 14, backgroundColor: '#F8FAFC' },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  sampleLink: { fontSize: 13, fontWeight: '700', color: '#1D4ED8' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  field: { gap: 5 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: { fontSize: 12, fontWeight: '600', color: '#475569' },
  pickupMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  gpsBtnText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  pinnedBadge: { fontSize: 11, fontWeight: '700', color: '#059669' },
  searchRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  findBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  findBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  dropdown: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownTextWrap: { flex: 1, gap: 2 },
  dropdownTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  dropdownSub: { fontSize: 11, color: '#64748B' },
  routeBanner: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  routeBannerTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeBannerTitle: { fontSize: 13, fontWeight: '800', color: '#10B981' },
  routeBannerSub: { fontSize: 11, color: '#CBD5E1' },
  coordToggle: { alignSelf: 'flex-start', paddingVertical: 2 },
  coordToggleText: { fontSize: 12, fontWeight: '600', color: '#1D4ED8' },
  rawCoordsWrap: { gap: 8 },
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
  coordRow: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  selectChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  selectChipDisabled: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  selectChipText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  selectChipTextActive: { color: '#FFFFFF' },
  selectChipTextDisabled: { color: '#94A3B8' },
  warnText: { fontSize: 13, color: '#B45309' },
  marginHint: { fontSize: 12, fontWeight: '600', color: '#059669' },
  submitBtn: {
    backgroundColor: '#1D4ED8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 24,
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
