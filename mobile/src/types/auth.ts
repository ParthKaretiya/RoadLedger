export type UserRole = 'admin' | 'driver';

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  pushToken?: string | null;
  licensePhotoUrl?: string | null;
  isActive?: boolean;
  createdAt?: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}
