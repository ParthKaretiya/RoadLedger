import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';
import { create as createAxios } from 'axios';
import { getToken } from '@/services/authStorage';
import { AuthUser, LoginResponse } from '@/types/auth';
import {
  ActiveTripSummary,
  CreateDriverInput,
  CreateTripInput,
  DriverHistoryResponse,
  DriverUser,
  Expense,
  ExpenseType,
  FleetAlert,
  GeoPlace,
  GeoRouteResult,
  LocationPostResponse,
  MonthlyReport,
  PaymentMode,
  RouteBreadcrumb,
  Trip,
  TripSettlementReport,
  TripStatus,
  TripWallet,
  Vehicle,
  VehicleInput,
} from '@/types/fleet';

function extractLanIp(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const cleaned = rawUrl.replace(/^[a-zA-Z+.-]+:\/\//, '');
  const host = cleaned.split('/')[0]?.split(':')[0]?.trim() || '';
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return null;
  if (host === '127.0.0.1' || host.startsWith('172.19.')) return null;
  return host;
}

function isPrivateOrLocalUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    url
  );
}

function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl && !isPrivateOrLocalUrl(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }

  if (Platform.OS !== 'web') {
    const scriptUrl = (
      NativeModules as { SourceCode?: { scriptURL?: string } }
    )?.SourceCode?.scriptURL;
    const manifest2Host = (
      Constants as unknown as {
        manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
      }
    ).manifest2?.extra?.expoClient?.hostUri;

    const detectedHost =
      extractLanIp(scriptUrl) ||
      extractLanIp(Constants.expoConfig?.hostUri) ||
      extractLanIp(manifest2Host) ||
      extractLanIp(Constants.linkingUri);

    if (detectedHost) {
      return `http://${detectedHost}:5000/api`;
    }
  }

  return envUrl || 'http://10.227.24.6:5000/api';
}

export const API_BASE_URL = resolveApiBaseUrl();

export const SERVER_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

const IS_REMOTE_HTTPS = API_BASE_URL.startsWith('https://');

export function resolveAssetUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  return `${SERVER_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}

let inMemoryToken: string | null = null;

export function setAuthTokenHeader(token: string | null): void {
  inMemoryToken = token;
}

export const api = createAxios({
  baseURL: API_BASE_URL,
  timeout: IS_REMOTE_HTTPS ? 25000 : 7000,
});

api.interceptors.request.use(async (config) => {
  const token = inMemoryToken ?? (await getToken());
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface HealthResponse {
  ok: boolean;
  service: string;
  db: {
    status: string;
    name: string | null;
  };
  timestamp: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/health', {
    timeout: IS_REMOTE_HTTPS ? 20000 : 4000,
  });
  return data;
}

export async function loginRequest(
  phone: string,
  password: string
): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>('/auth/login', {
    phone,
    password,
  });
  return data;
}

export async function fetchMeRequest(): Promise<AuthUser> {
  const { data } = await api.get<{ user: AuthUser }>('/auth/me', {
    timeout: IS_REMOTE_HTTPS ? 15000 : 4500,
  });
  return data.user;
}

export async function savePushToken(pushToken: string | null): Promise<void> {
  await api.patch('/auth/push-token', { pushToken });
}

// Users / Drivers
export async function fetchDrivers(): Promise<DriverUser[]> {
  const { data } = await api.get<{ users: DriverUser[] }>('/users?role=driver');
  return data.users;
}

export async function createDriver(
  payload: CreateDriverInput
): Promise<DriverUser> {
  const { data } = await api.post<{ user: DriverUser }>('/users', {
    ...payload,
    role: 'driver',
  });
  return data.user;
}

export async function updateDriver(
  id: string,
  updates: Partial<{ name: string; isActive: boolean; password: string }>
): Promise<DriverUser> {
  const { data } = await api.patch<{ user: DriverUser }>(
    `/users/${id}`,
    updates
  );
  return data.user;
}

export async function uploadLicensePhoto(uri: string): Promise<AuthUser> {
  const formData = new FormData();
  formData.append('photo', {
    uri,
    name: `license-${Date.now()}.jpg`,
    type: 'image/jpeg',
  } as unknown as Blob);

  const { data } = await api.post<{ user: AuthUser }>(
    '/users/me/license-photo',
    formData,
    {
      timeout: 45000,
      transformRequest: (payload) => payload,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return data.user;
}

// Vehicles
export async function fetchVehicles(): Promise<Vehicle[]> {
  const { data } = await api.get<{ vehicles: Vehicle[] }>('/vehicles');
  return data.vehicles;
}

export async function createVehicle(payload: VehicleInput): Promise<Vehicle> {
  const { data } = await api.post<{ vehicle: Vehicle }>('/vehicles', payload);
  return data.vehicle;
}

export async function updateVehicle(
  id: string,
  payload: Partial<VehicleInput> & { isActive?: boolean }
): Promise<Vehicle> {
  const { data } = await api.patch<{ vehicle: Vehicle }>(
    `/vehicles/${id}`,
    payload
  );
  return data.vehicle;
}

export async function deleteVehicle(id: string): Promise<void> {
  await api.delete(`/vehicles/${id}`);
}

// Trips
export async function fetchTrips(status = 'all'): Promise<Trip[]> {
  const { data } = await api.get<{ trips: Trip[] }>(
    `/trips?status=${encodeURIComponent(status)}`
  );
  return data.trips;
}

export async function fetchActiveTrips(
  includePoints = false
): Promise<ActiveTripSummary[]> {
  const query = includePoints ? '?includePoints=true' : '';
  const { data } = await api.get<{ trips: ActiveTripSummary[] }>(
    `/trips/active${query}`
  );
  return data.trips;
}

export async function fetchMyTrips(): Promise<Trip[]> {
  const { data } = await api.get<{ trips: Trip[] }>('/trips/mine');
  return data.trips;
}

export async function fetchTripById(id: string): Promise<Trip> {
  const { data } = await api.get<{ trip: Trip }>(`/trips/${id}`);
  return data.trip;
}

export async function createTrip(payload: CreateTripInput): Promise<Trip> {
  const { data } = await api.post<{ trip: Trip }>('/trips', payload, {
    timeout: 15000,
  });
  return data.trip;
}

export async function updateTripStatus(
  id: string,
  options: {
    status: TripStatus;
    note?: string;
    rejectionReason?: string;
    driverId?: string;
    photoUris?: string[];
  }
): Promise<Trip> {
  if (options.photoUris && options.photoUris.length > 0) {
    const formData = new FormData();
    formData.append('status', options.status);
    if (options.note) formData.append('note', options.note);
    if (options.rejectionReason) {
      formData.append('rejectionReason', options.rejectionReason);
    }
    if (options.driverId) formData.append('driverId', options.driverId);

    options.photoUris.forEach((uri, idx) => {
      formData.append('photos', {
        uri,
        name: `trip-${options.status}-${Date.now()}-${idx}.jpg`,
        type: 'image/jpeg',
      } as unknown as Blob);
    });

    const { data } = await api.patch<{ trip: Trip }>(
      `/trips/${id}/status`,
      formData,
      {
        timeout: 45000,
        transformRequest: (payload) => payload,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return data.trip;
  }

  const { data } = await api.patch<{ trip: Trip }>(`/trips/${id}/status`, {
    status: options.status,
    note: options.note,
    rejectionReason: options.rejectionReason,
    driverId: options.driverId,
  });
  return data.trip;
}

// Live Tracking & Breadcrumbs
export async function postTripLocation(
  tripId: string,
  payload: {
    lat: number;
    lng: number;
    accuracy?: number | null;
    speed?: number | null;
    forcePoint?: boolean;
    isSimulated?: boolean;
    resetSimulation?: boolean;
  }
): Promise<LocationPostResponse> {
  const { data } = await api.post<LocationPostResponse>(
    `/trips/${tripId}/location`,
    payload
  );
  return data;
}

export async function fetchTripPoints(
  tripId: string,
  since?: string
): Promise<RouteBreadcrumb[]> {
  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const { data } = await api.get<{ points: RouteBreadcrumb[] }>(
    `/trips/${tripId}/points${query}`
  );
  return data.points;
}

// Expenses, Wallet & Alerts
export async function addTripExpense(
  tripId: string,
  payload: {
    type: ExpenseType;
    amount: number;
    litres?: number | null;
    paymentMode: PaymentMode;
    note?: string;
    receiptUri: string;
    lat?: number | null;
    lng?: number | null;
    accuracy?: number | null;
  }
): Promise<{ expense: Expense; wallet: TripWallet; alerts: FleetAlert[] }> {
  const formData = new FormData();
  formData.append('type', payload.type);
  formData.append('amount', String(payload.amount));
  formData.append('paymentMode', payload.paymentMode);
  if (payload.litres !== undefined && payload.litres !== null) {
    formData.append('litres', String(payload.litres));
  }
  if (payload.note) formData.append('note', payload.note);
  if (payload.lat !== undefined && payload.lat !== null) {
    formData.append('lat', String(payload.lat));
  }
  if (payload.lng !== undefined && payload.lng !== null) {
    formData.append('lng', String(payload.lng));
  }
  if (payload.accuracy !== undefined && payload.accuracy !== null) {
    formData.append('accuracy', String(payload.accuracy));
  }

  formData.append('receipt', {
    uri: payload.receiptUri,
    name: `receipt-${Date.now()}.jpg`,
    type: 'image/jpeg',
  } as unknown as Blob);

  const { data } = await api.post<{
    expense: Expense;
    wallet: TripWallet;
    alerts: FleetAlert[];
  }>(`/trips/${tripId}/expenses`, formData, {
    timeout: 45000,
    transformRequest: (payload) => payload,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

export async function fetchTripExpenses(
  tripId: string
): Promise<{ expenses: Expense[]; wallet: TripWallet }> {
  const { data } = await api.get<{ expenses: Expense[]; wallet: TripWallet }>(
    `/trips/${tripId}/expenses`
  );
  return data;
}

export async function fetchMyExpenses(): Promise<{
  trip: {
    id: string;
    tripCode: string;
    status: TripStatus;
    from: { address: string };
    to: { address: string };
    advance: number;
  } | null;
  expenses: Expense[];
  wallet: TripWallet | null;
}> {
  const { data } = await api.get('/expenses/mine');
  return data;
}

export async function fetchAlerts(): Promise<{
  alerts: FleetAlert[];
  unresolvedCount: number;
}> {
  const { data } = await api.get<{
    alerts: FleetAlert[];
    unresolvedCount: number;
  }>('/alerts');
  return data;
}

export async function resolveAlert(alertId: string): Promise<FleetAlert> {
  const { data } = await api.patch<{ alert: FleetAlert }>(
    `/alerts/${alertId}/resolve`
  );
  return data.alert;
}

// Reports & History
export async function fetchTripReport(
  tripId: string
): Promise<TripSettlementReport> {
  const { data } = await api.get<TripSettlementReport>(
    `/reports/trip/${tripId}`
  );
  return data;
}

export async function fetchMonthlyReport(
  month?: string
): Promise<MonthlyReport> {
  const query = month ? `?month=${encodeURIComponent(month)}` : '';
  const { data } = await api.get<MonthlyReport>(`/reports/monthly${query}`);
  return data;
}

export async function fetchDriverHistory(): Promise<DriverHistoryResponse> {
  const { data } = await api.get<DriverHistoryResponse>(
    '/reports/driver/history'
  );
  return data;
}

// Geocoding & Real Road Distance
export async function searchPlaces(query: string): Promise<GeoPlace[]> {
  const { data } = await api.get<{ places: GeoPlace[] }>(
    `/geo/search?q=${encodeURIComponent(query)}`
  );
  return data.places;
}

export async function fetchRoadRoute(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): Promise<GeoRouteResult> {
  const params = new URLSearchParams({
    fromLat: String(fromLat),
    fromLng: String(fromLng),
    toLat: String(toLat),
    toLng: String(toLng),
  });
  const { data } = await api.get<GeoRouteResult>(
    `/geo/route?${params.toString()}`
  );
  return data;
}
