import { StudioPiece, StudioRequest } from '../types';
import { authService } from './authService';

const DEFAULT_STAGING_STOREFRONT_URL = 'https://vistara-krafts-storefront-staging.ad4064773.workers.dev';
const DEFAULT_PROD_STOREFRONT_URL = 'https://www.vistarakrafts.com';

function resolveStorefrontApiBase(): string {
  const configured = (import.meta as any).env?.VITE_STOREFRONT_API_URL;
  if (configured && typeof configured === 'string' && configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { hostname, search } = window.location;
    const params = new URLSearchParams(search || '');
    const override = params.get('apiBase');
    if (override) return override.replace(/\/+$/, '');
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.includes('preview') ||
      hostname.includes('staging')
    ) {
      return DEFAULT_STAGING_STOREFRONT_URL;
    }
    return DEFAULT_PROD_STOREFRONT_URL;
  }
  return DEFAULT_PROD_STOREFRONT_URL;
}

function getHeaders(includeAuth = true): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (includeAuth) {
    const token = authService.getToken();
    if (token) {
      headers['X-Admin-Token'] = token;
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return headers;
}

export const customStudioService = {
  async listPieces(): Promise<StudioPiece[]> {
    const base = resolveStorefrontApiBase();
    const res = await fetch(`${base}/api/custom-studio/pieces?includeDrafts=1`, {
      method: 'GET',
      headers: getHeaders(true)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      if (res.status === 401) authService.handleSessionExpired();
      throw new Error(data?.error || `Failed to load studio pieces (${res.status})`);
    }
    return Array.isArray(data.pieces) ? data.pieces : [];
  },

  async savePiece(piece: Partial<StudioPiece>): Promise<StudioPiece> {
    const base = resolveStorefrontApiBase();
    const res = await fetch(`${base}/api/custom-studio/pieces`, {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify(piece)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success || !data?.piece) {
      if (res.status === 401) authService.handleSessionExpired();
      throw new Error(data?.error || `Failed to save studio piece (${res.status})`);
    }
    return data.piece;
  },

  async deletePiece(id: string): Promise<void> {
    const base = resolveStorefrontApiBase();
    const res = await fetch(`${base}/api/custom-studio/pieces?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      if (res.status === 401) authService.handleSessionExpired();
      throw new Error(data?.error || `Failed to delete studio piece (${res.status})`);
    }
  },

  async listRequests(): Promise<StudioRequest[]> {
    const base = resolveStorefrontApiBase();
    const res = await fetch(`${base}/api/custom-studio/requests`, {
      method: 'GET',
      headers: getHeaders(true)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      if (res.status === 401) authService.handleSessionExpired();
      throw new Error(data?.error || `Failed to load studio enquiries (${res.status})`);
    }
    return Array.isArray(data.requests) ? data.requests : [];
  },

  async updateRequestStatus(
    id: string,
    statusOrUpdates: StudioRequest['status'] | { status?: StudioRequest['status']; quotedPrice?: number | null; quoteNote?: string }
  ): Promise<StudioRequest> {
    const base = resolveStorefrontApiBase();
    const payload = typeof statusOrUpdates === 'string' ? { id, status: statusOrUpdates } : { id, ...statusOrUpdates };
    const res = await fetch(`${base}/api/custom-studio/requests`, {
      method: 'PATCH',
      headers: getHeaders(true),
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      if (res.status === 401) authService.handleSessionExpired();
      throw new Error(data?.error || `Failed to update request status (${res.status})`);
    }
    return data.request;
  },

  async resolveCustomOrderFileUrl(path: string): Promise<string> {
    const cleanPath = String(path || '').trim();
    if (!cleanPath) return '';
    if (/^https?:\/\//i.test(cleanPath)) return cleanPath;
    const base = resolveStorefrontApiBase();
    const res = await fetch(`${base}/api/custom-order-file?path=${encodeURIComponent(cleanPath)}`, {
      headers: getHeaders(true)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success || !data?.url) {
      throw new Error(data?.error || 'Unable to load private upload.');
    }
    return String(data.url);
  }
};
