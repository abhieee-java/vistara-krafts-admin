import { authService } from './authService';

export interface InboundEmailAttachment {
  id: string;
  filename?: string;
  content_type?: string;
  size?: number;
  download_url?: string;
  expires_at?: string;
}

export interface InboundEmailSummary {
  id: string;
  from: string;
  to: string[];
  subject: string;
  created_at: string;
  cc?: string[];
  bcc?: string[];
  reply_to?: string[];
  message_id?: string;
  attachments?: InboundEmailAttachment[];
}

export interface InboundEmailDetail extends InboundEmailSummary {
  html?: string | null;
  text?: string | null;
  headers?: Record<string, string>;
  authentication?: {
    spf?: string;
    dkim?: string;
    dmarc?: string;
  };
}

export interface InboundEmailListResponse {
  data: InboundEmailSummary[];
  has_more: boolean;
}

const SEEN_EMAILS_STORAGE_KEY = 'vk_admin_seen_inbound_emails_v1';

async function authorizedFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = authService.getToken();
  if (!token) {
    throw new Error('Unauthorized: Please sign in as the store owner.');
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...(init.headers || {})
    }
  });

  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    if (res.status === 401) {
      authService.handleSessionExpired();
    }
    const errMsg = (json && json.error) || `Request failed (${res.status})`;
    const err = new Error(errMsg);
    (err as any).status = res.status;
    (err as any).code = json?.code;
    throw err;
  }

  return json as T;
}

export const inboundEmailService = {
  async listEmails(params?: { limit?: number; after?: string; to?: string }): Promise<InboundEmailListResponse> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.after) qs.set('after', params.after);
    if (params?.to) qs.set('to', params.to);
    const query = qs.toString();

    const res = await authorizedFetch<{ success: boolean; data: InboundEmailSummary[]; has_more: boolean }>(
      `/api/inbound-emails${query ? `?${query}` : ''}`
    );

    return {
      data: Array.isArray(res.data) ? res.data : [],
      has_more: Boolean(res.has_more)
    };
  },

  async getEmailDetail(emailId: string): Promise<InboundEmailDetail> {
    const res = await authorizedFetch<{ success: boolean; data: InboundEmailDetail }>(
      `/api/inbound-emails?id=${encodeURIComponent(emailId)}`
    );
    return res.data;
  },

  async replyToEmail(payload: {
    to: string | string[];
    subject: string;
    text: string;
    inReplyTo?: string;
  }): Promise<{ id?: string }> {
    const res = await authorizedFetch<{ success: boolean; data: { id?: string } }>('/api/inbound-emails', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    return res.data || {};
  },

  getSeenIds(): Set<string> {
    try {
      const raw = localStorage.getItem(SEEN_EMAILS_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  },

  markSeen(emailId: string): Set<string> {
    const seen = this.getSeenIds();
    seen.add(String(emailId));
    try {
      const trimmed = Array.from(seen).slice(-500);
      localStorage.setItem(SEEN_EMAILS_STORAGE_KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent('vk_inbox_seen_updated'));
    } catch {
      // ignore storage errors
    }
    return seen;
  },

  markAllSeen(emailIds: string[]): Set<string> {
    const seen = this.getSeenIds();
    for (const id of emailIds) seen.add(String(id));
    try {
      const trimmed = Array.from(seen).slice(-500);
      localStorage.setItem(SEEN_EMAILS_STORAGE_KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent('vk_inbox_seen_updated'));
    } catch {
      // ignore storage errors
    }
    return seen;
  },

  countUnread(emails: InboundEmailSummary[]): number {
    if (!Array.isArray(emails) || emails.length === 0) return 0;
    const seen = this.getSeenIds();
    return emails.filter((e) => !seen.has(String(e.id))).length;
  }
};
