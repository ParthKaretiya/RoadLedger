import { AuthUser } from './auth';

export type DriverUser = AuthUser;

export interface CreateDriverInput {
  name: string;
  phone: string;
  password: string;
}

export interface Vehicle {
  id: string;
  number: string;
  model: string;
  avgKmPerL: number;
  serviceDue: string;
  insuranceDue: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface VehicleInput {
  number: string;
  model: string;
  avgKmPerL: number;
  serviceDue: string;
  insuranceDue: string;
}

export type TripStatus =
  | 'assigned'
  | 'accepted'
  | 'rejected'
  | 'in_progress'
  | 'arrived_drop'
  | 'completed'
  | 'settled';

export interface LocationPoint {
  address: string;
  lat?: number | null;
  lng?: number | null;
}

export interface StatusHistoryEntry {
  status: TripStatus;
  changedAt: string;
  note?: string | null;
}

export interface Trip {
  id: string;
  tripCode: string;
  from: LocationPoint;
  to: LocationPoint;
  loadDescription?: string;
  deadline?: string | null;
  driver: {
    id: string;
    name?: string;
    phone?: string;
  };
  vehicle: {
    id: string;
    number?: string;
    model?: string;
    avgKmPerL?: number;
  };
  freight?: number;
  advance: number;
  driverPay: number;
  status: TripStatus;
  rejectionReason?: string | null;
  conditionPhotos: string[];
  podPhotoUrl?: string | null;
  distanceKm: number;
  plannedDistanceKm?: number | null;
  plannedDurationMinutes?: number | null;
  plannedPath?: { lat: number; lng: number }[];
  currentLocation?: {
    lat?: number | null;
    lng?: number | null;
    updatedAt?: string | null;
  };
  statusHistory: StatusHistoryEntry[];
  acceptedAt?: string | null;
  startedAt?: string | null;
  arrivedAt?: string | null;
  completedAt?: string | null;
  settledAt?: string | null;
  rejectedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTripInput {
  from: LocationPoint;
  to: LocationPoint;
  loadDescription?: string;
  deadline?: string | null;
  driverId: string;
  vehicleId: string;
  freight: number;
  advance: number;
  driverPay: number;
  plannedDistanceKm?: number | null;
  plannedDurationMinutes?: number | null;
  plannedPath?: { lat: number; lng: number }[];
}

export interface GeoPlace {
  label: string;
  shortLabel: string;
  lat: number;
  lng: number;
}

export interface GeoRouteResult {
  distanceKm: number;
  durationMinutes: number;
  straightKm: number;
  source: 'osrm' | 'haversine';
  path: { lat: number; lng: number }[];
}

export interface ActiveTripSummary {
  id: string;
  tripCode: string;
  from: LocationPoint;
  to: LocationPoint;
  status: TripStatus;
  distanceKm: number;
  startedAt?: string | null;
  plannedPath?: { lat: number; lng: number }[];
  currentLocation?: {
    lat?: number | null;
    lng?: number | null;
    updatedAt?: string | null;
  };
  advance: number;
  freight?: number;
  driver: {
    id: string;
    name: string;
    phone: string;
  } | null;
  vehicle: {
    id: string;
    number: string;
    model: string;
  } | null;
  routePoints?: {
    lat: number;
    lng: number;
    recordedAt: string;
  }[];
}

export interface RouteBreadcrumb {
  id: string;
  lat: number;
  lng: number;
  accuracy?: number | null;
  speed?: number | null;
  recordedAt: string;
}

export interface LocationPostResponse {
  ignoredTeleport?: boolean;
  currentLocation: {
    lat: number;
    lng: number;
    updatedAt: string;
  };
  distanceKm: number;
  status: TripStatus;
  savedBreadcrumb: boolean;
  arrivedDrop: boolean;
}

export type ExpenseType = 'petrol' | 'toll' | 'food' | 'repair' | 'other';
export type PaymentMode = 'cash_advance' | 'fastag' | 'owner_paid';

export interface ExpenseFlags {
  offRoute: boolean;
  offRouteKm: number | null;
  lowConfidenceGps: boolean;
  mileageAlert: boolean;
  mileageNote: string | null;
}

export interface Expense {
  id: string;
  trip: string;
  driver: string;
  type: ExpenseType;
  amount: number;
  litres?: number | null;
  paymentMode: PaymentMode;
  note?: string;
  receiptUrl: string;
  location?: {
    lat?: number | null;
    lng?: number | null;
    accuracy?: number | null;
  };
  flags: ExpenseFlags;
  capturedAt: string;
}

export interface TripWallet {
  advanceGiven: number;
  cashSpent: number;
  totalExpenses: number;
  remainingAdvance: number;
}

export interface FleetAlert {
  id: string;
  type: string;
  severity: 'warning' | 'critical';
  title: string;
  message: string;
  trip?: { id: string; tripCode?: string } | null;
  driver?: { id: string; name?: string } | null;
  vehicle?: { id: string; number?: string } | null;
  expenseId?: string | null;
  resolved: boolean;
  createdAt: string;
}

export interface TripSettlement {
  freight: number;
  totalExpenses: number;
  cashSpent: number;
  nonCashExpenses: number;
  driverPay: number;
  profit: number;
  advanceGiven: number;
  remainingAdvance: number;
  expensesByCategory: Record<ExpenseType, number>;
  flaggedCount: number;
  mileageAlertCount: number;
}

export interface TripSettlementReport {
  trip: Trip;
  settlement: TripSettlement;
  expenses: Expense[];
}

export interface DriverLeaderboardEntry {
  id: string;
  name: string;
  phone: string;
  tripsCompleted: number;
  distanceKm: number;
  profitGenerated: number;
  trustScore: number;
}

export interface MonthlyTripSummary {
  id: string;
  tripCode: string;
  from: string;
  to: string;
  status: TripStatus;
  driverName: string;
  vehicleNumber: string;
  distanceKm: number;
  freight: number;
  totalExpenses: number;
  driverPay: number;
  profit: number;
  remainingAdvance: number;
  completedAt?: string | null;
  settledAt?: string | null;
}

export interface MonthlyReport {
  month: string;
  summary: {
    totalTrips: number;
    closedTrips: number;
    totalDistanceKm: number;
    totalFreight: number;
    totalExpenses: number;
    totalDriverPay: number;
    netProfit: number;
    onTimeRate: number | null;
    deadlinedClosed: number;
    onTimeCount: number;
  };
  expensesByCategory: Record<ExpenseType, number>;
  driverLeaderboard: DriverLeaderboardEntry[];
  tripSummaries: MonthlyTripSummary[];
}

export interface DriverHistoryItem {
  id: string;
  tripCode: string;
  from: string;
  to: string;
  status: TripStatus;
  vehicleNumber: string;
  distanceKm: number;
  driverPay: number;
  advanceGiven: number;
  cashSpent: number;
  remainingAdvance: number;
  completedAt?: string | null;
  settledAt?: string | null;
  updatedAt: string;
}

export interface DriverHistoryResponse {
  summary: {
    completedCount: number;
    totalEarnings: number;
    totalDistanceKm: number;
    trustScore: number;
  };
  history: DriverHistoryItem[];
}
