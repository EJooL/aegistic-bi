// Studio, Auth & Audit API helpers (separate from api.ts to avoid merge conflicts)
import {
  API_BASE_URL,
  ApiError,
  type DashboardBoard,
  type DashboardCard,
} from './api';

// ---------------------------------------------------------------------------
// Auth Types & Session Storage
// ---------------------------------------------------------------------------
export type UserRole = 'admin' | 'analyst' | 'viewer' | string;

export interface StudioAuthUser {
  id?: string;
  name: string;
  email: string;
  workspace: string;
  role?: UserRole;
  rls_region?: string | null;
  plan?: string;
  plan_expires_at?: string | null;
}

export interface AuthResponse {
  access_token?: string;
  token?: string;
  user: StudioAuthUser;
}

export interface GoogleAuthConfigResponse {
  enabled: boolean;
  client_id: string | null;
}

export interface SignupPayload {
  name: string;
  email: string;
  password: string;
  workspace?: string;
  role?: UserRole;
  rls_region?: string | null;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export const AUTH_USER_STORAGE_KEY = 'aegistic_user';
export const AUTH_TOKEN_STORAGE_KEY = 'aegistic_token';

export function getStoredAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAuthSession(user: StudioAuthUser, token?: string | null): void {
  try {
    window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function clearAuthSession(): void {
  try {
    window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// ---------------------------------------------------------------------------
// Source Preview Types — GET /api/v1/sources/{source_id}/preview
// ---------------------------------------------------------------------------
export interface SourcePreviewColumn {
  name: string;
  type: string;
}

export interface SourcePreviewResponse {
  source_id: string;
  table_name: string;
  columns: SourcePreviewColumn[];
  rows: Record<string, string | number | boolean | null>[];
  total_rows?: number;
}

// ---------------------------------------------------------------------------
// Audit Log Types — GET /api/v1/audit/logs
// ---------------------------------------------------------------------------
export interface AuditLogEntry {
  id: string | number;
  timestamp: string;
  user_email: string;
  workspace: string;
  question: string;
  status: string;
  latency_ms: number;
  metrics?: string[];
  compiled_sql?: string | null;
}

export interface AuditLogsResponse {
  logs: AuditLogEntry[];
  total?: number;
}

// ---------------------------------------------------------------------------
// Internal Fetch Wrapper
// ---------------------------------------------------------------------------
async function studioFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status} ${res.statusText}`;
    try {
      const payload = await res.json();
      if (typeof payload?.detail === 'string') {
        detail = payload.detail;
      } else if (payload?.detail) {
        detail = JSON.stringify(payload.detail);
      }
    } catch {
      // Ignore JSON parse errors
    }
    throw new ApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

// ---------------------------------------------------------------------------
// API Calls
// ---------------------------------------------------------------------------
export function fetchSourcePreview(
  sourceId: string,
  limit = 15,
  tableName?: string
): Promise<SourcePreviewResponse> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (tableName) {
    params.set('table_name', tableName);
  }
  return studioFetch<SourcePreviewResponse>(
    `/api/v1/sources/${encodeURIComponent(sourceId)}/preview?${params.toString()}`
  );
}

export function signupUser(payload: SignupPayload): Promise<AuthResponse> {
  return studioFetch<AuthResponse>('/api/v1/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return studioFetch<AuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser(): Promise<{ user: StudioAuthUser }> {
  return studioFetch<{ user: StudioAuthUser }>('/api/v1/auth/me');
}

export function fetchGoogleAuthConfig(): Promise<GoogleAuthConfigResponse> {
  return studioFetch<GoogleAuthConfigResponse>('/api/v1/auth/google/config');
}

export function authWithGoogle(
  credential: string,
  workspace?: string
): Promise<AuthResponse> {
  return studioFetch<AuthResponse>('/api/v1/auth/google', {
    method: 'POST',
    body: JSON.stringify({
      credential,
      workspace: workspace || null,
    }),
  });
}

export function fetchAuditLogs(options?: {
  limit?: number;
  status?: string;
}): Promise<AuditLogsResponse> {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.status && options.status !== 'all') {
    params.set('status', options.status);
  }
  const qs = params.toString();
  return studioFetch<AuditLogsResponse>(`/api/v1/audit/logs${qs ? `?${qs}` : ''}`);
}

export interface AutoGenerateDashboardResponse {
  board: DashboardBoard;
  cards: DashboardCard[];
  generated_count: number;
  model_name: string;
}

export function autoGenerateDashboardFromStudio(
  modelName: string,
  boardName?: string
): Promise<AutoGenerateDashboardResponse> {
  return studioFetch<AutoGenerateDashboardResponse>('/api/v1/dashboards/auto-generate', {
    method: 'POST',
    body: JSON.stringify({
      model_name: modelName,
      board_name: boardName ?? null,
    }),
  });
}

// ---------------------------------------------------------------------------
// Billing & Midtrans Snap — /api/v1/billing/*
// ---------------------------------------------------------------------------
export interface BillingPaymentItem {
  order_id: string;
  user_email: string;
  workspace: string;
  plan: string;
  amount_idr: number;
  status: string;
  snap_token?: string | null;
  redirect_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BillingStatusResponse {
  plan: string;
  plan_expires_at?: string | null;
  midtrans_enabled: boolean;
  midtrans_client_key?: string | null;
  is_production: boolean;
  pro_price_idr: number;
  payments: BillingPaymentItem[];
}

export interface MidtransCheckoutResponse {
  order_id: string;
  snap_token: string;
  redirect_url?: string | null;
  client_key: string;
  is_production: boolean;
  amount_idr: number;
}

export interface VerifyOrderResponse {
  order_id: string;
  status: string;
  plan: string;
  plan_expires_at?: string | null;
  upgraded?: boolean;
}

export function fetchBillingStatus(): Promise<BillingStatusResponse> {
  return studioFetch<BillingStatusResponse>('/api/v1/billing/status');
}

export function createMidtransCheckout(
  plan = 'pro'
): Promise<MidtransCheckoutResponse> {
  return studioFetch<MidtransCheckoutResponse>('/api/v1/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ plan }),
  });
}

export function verifyMidtransOrder(
  orderId: string
): Promise<VerifyOrderResponse> {
  return studioFetch<VerifyOrderResponse>(
    `/api/v1/billing/verify/${encodeURIComponent(orderId)}`,
    { method: 'POST' }
  );
}
