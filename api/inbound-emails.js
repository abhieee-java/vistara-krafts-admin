const DEFAULT_SUPABASE_URL = 'https://niamxrskqhjvzwxomxrx.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_gK22Lr7xNqKI7VFAfnsQTA_7UD0S2iu';
const DUMMY_ADMIN_MASTER_TOKEN = '94e9f785e5ff7fd73a3ce61a7fcc6d709e723ba78a871061d3065bb0689a48b2';
const RESEND_BASE_URL = 'https://api.resend.com';

async function verifyOwnerSession(token) {
  if (!token || typeof token !== 'string' || !token.trim() || token.trim() === DUMMY_ADMIN_MASTER_TOKEN) {
    return { ok: false, status: 401, error: 'Unauthorized: Valid owner session token required.' };
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  try {
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/get_admin_orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseAnonKey,
        'Authorization': `Bearer ${supabaseAnonKey}`
      },
      body: JSON.stringify({ p_token: token.trim() })
    });

    if (!rpcRes.ok) {
      return { ok: false, status: 401, error: 'Unauthorized: Owner session expired or invalid.' };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, status: 502, error: 'Unable to verify owner session with authentication backend.' };
  }
}

async function resendFetch(path, apiKey, init = {}) {
  const res = await fetch(`${RESEND_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(init.headers || {})
    }
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (_e) {
    json = null;
  }

  if (!res.ok) {
    const msg = (json && (json.message || json.error)) || `Resend API error (${res.status})`;
    const error = new Error(msg);
    error.statusCode = res.status;
    throw error;
  }

  return json;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed. Use GET or POST.' });
  }

  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  const token = String(authHeader).replace(/^Bearer\s+/i, '').trim();
  const authCheck = await verifyOwnerSession(token);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ success: false, error: authCheck.error });
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendApiKey) {
    return res.status(503).json({
      success: false,
      code: 'RESEND_NOT_CONFIGURED',
      error: 'Resend API key is not configured on the server. Set RESEND_API_KEY in server environment variables.'
    });
  }

  try {
    if (req.method === 'GET') {
      const parsedUrl = new URL(req.url || '/api/inbound-emails', 'http://localhost');
      const emailId = (req.query?.id || parsedUrl.searchParams.get('id') || '').trim();

      if (emailId) {
        const [detail, attachmentsRes] = await Promise.all([
          resendFetch(`/emails/receiving/${encodeURIComponent(emailId)}`, resendApiKey),
          resendFetch(`/emails/receiving/${encodeURIComponent(emailId)}/attachments`, resendApiKey).catch(() => ({ data: [] }))
        ]);

        const attachments = Array.isArray(attachmentsRes?.data)
          ? attachmentsRes.data
          : (Array.isArray(detail?.attachments) ? detail.attachments : []);

        return res.status(200).json({
          success: true,
          data: {
            ...detail,
            attachments
          }
        });
      }

      const params = new URLSearchParams();
      const limit = req.query?.limit || parsedUrl.searchParams.get('limit');
      const after = req.query?.after || parsedUrl.searchParams.get('after');
      const before = req.query?.before || parsedUrl.searchParams.get('before');
      const to = req.query?.to || parsedUrl.searchParams.get('to');
      if (limit) params.set('limit', String(limit));
      if (after) params.set('after', String(after));
      if (before) params.set('before', String(before));
      if (to) params.set('to', String(to));

      const qs = params.toString();
      const listRes = await resendFetch(`/emails/receiving${qs ? `?${qs}` : ''}`, resendApiKey);

      return res.status(200).json({
        success: true,
        data: Array.isArray(listRes?.data) ? listRes.data : [],
        has_more: Boolean(listRes?.has_more)
      });
    }

    // POST: Reply directly from the Admin Inbox
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const toList = Array.isArray(body.to) ? body.to : (body.to ? [String(body.to)] : []);
    const subject = String(body.subject || '').trim();
    const text = String(body.text || '').trim();
    const html = body.html ? String(body.html) : undefined;
    const inReplyTo = body.inReplyTo ? String(body.inReplyTo).trim() : '';

    if (toList.length === 0 || !subject || (!text && !html)) {
      return res.status(400).json({
        success: false,
        error: 'Recipient (to), subject, and message body are required.'
      });
    }

    const supportOverride = (process.env.RESEND_SUPPORT_FROM_EMAIL || '').trim();
    const legacyOverride = (process.env.RESEND_FROM_EMAIL || '').trim();
    const fromEmail =
      supportOverride ||
      (legacyOverride && legacyOverride.toLowerCase().includes('support@') ? legacyOverride : '') ||
      'Vistāra Krafts Support <support@vistarakrafts.com>';
    const sendPayload = {
      from: fromEmail,
      reply_to: 'support@vistarakrafts.com',
      to: toList,
      subject,
      text: text || undefined,
      html: html || undefined,
      headers: inReplyTo ? { 'In-Reply-To': inReplyTo, 'References': inReplyTo } : undefined
    };

    const sent = await resendFetch('/emails', resendApiKey, {
      method: 'POST',
      body: JSON.stringify(sendPayload)
    });

    return res.status(200).json({ success: true, data: sent, from: fromEmail });
  } catch (err) {
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    return res.status(status).json({
      success: false,
      error: err.message || 'Failed to communicate with Resend Receiving API.'
    });
  }
}
