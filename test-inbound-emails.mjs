import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from './api/inbound-emails.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; }
  };
}

test('Admin Resend Receiving API Backend & UI Integration Suite', async (t) => {
  await t.test('1. Auth Guard: Rejects missing, dummy, or invalid owner tokens with 401', async () => {
    const res1 = createMockRes();
    await handler({ method: 'GET', url: '/api/inbound-emails', headers: {} }, res1);
    assert.strictEqual(res1.statusCode, 401);
    assert.strictEqual(res1.body.success, false);

    const res2 = createMockRes();
    await handler({
      method: 'GET',
      url: '/api/inbound-emails',
      headers: { authorization: 'Bearer 94e9f785e5ff7fd73a3ce61a7fcc6d709e723ba78a871061d3065bb0689a48b2' }
    }, res2);
    assert.strictEqual(res2.statusCode, 401);

    const prevFetch = global.fetch;
    global.fetch = async () => ({ ok: false, status: 400 });
    const res3 = createMockRes();
    await handler({
      method: 'GET',
      url: '/api/inbound-emails',
      headers: { authorization: 'Bearer expired_session_token' }
    }, res3);
    assert.strictEqual(res3.statusCode, 401);
    global.fetch = prevFetch;
  });

  await t.test('2. Server-Side Key Guard: Returns 503 if RESEND_API_KEY is missing', async () => {
    const prevKey = process.env.RESEND_API_KEY;
    const prevFetch = global.fetch;
    delete process.env.RESEND_API_KEY;
    global.fetch = async () => ({ ok: true, json: async () => [] });

    const res = createMockRes();
    await handler({
      method: 'GET',
      url: '/api/inbound-emails',
      headers: { authorization: 'Bearer valid_owner_session_xyz' }
    }, res);
    assert.strictEqual(res.statusCode, 503);
    assert.strictEqual(res.body.code, 'RESEND_NOT_CONFIGURED');

    if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    global.fetch = prevFetch;
  });

  await t.test('3. Resend Receiving API List, Detail, Attachments & Reply with server-side key', async () => {
    const prevKey = process.env.RESEND_API_KEY;
    const prevFetch = global.fetch;
    process.env.RESEND_API_KEY = 're_test_secret_never_exposed';

    const calls = [];
    global.fetch = async (url, init = {}) => {
      const payload = String(url).endsWith('/emails') ? JSON.parse(init.body || '{}') : null;
      calls.push({ url: String(url), sentPayload: payload, auth: init.headers?.Authorization || init.headers?.authorization });
      if (String(url).includes('/rest/v1/rpc/get_admin_orders')) {
        return { ok: true, json: async () => [] };
      }
      if (String(url).endsWith('/emails/receiving?limit=25')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            object: 'list',
            has_more: false,
            data: [{
              id: 'em_123',
              from: 'customer@example.com',
              to: ['support@vistarakrafts.com'],
              subject: 'Bridal Varmala Order Question',
              created_at: '2026-12-01T02:00:00Z',
              attachments: []
            }]
          })
        };
      }
      if (String(url).endsWith('/emails/receiving/em_123')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            id: 'em_123',
            from: 'customer@example.com',
            to: ['support@vistarakrafts.com'],
            subject: 'Bridal Varmala Order Question',
            created_at: '2026-12-01T02:00:00Z',
            html: '<p>Hello studio!</p>',
            text: 'Hello studio!',
            authentication: { spf: 'pass', dkim: 'pass', dmarc: 'pass' }
          })
        };
      }
      if (String(url).endsWith('/emails/receiving/em_123/attachments')) {
        return {
          ok: true,
          text: async () => JSON.stringify({
            data: [{ id: 'att_1', filename: 'bouquet.jpg', content_type: 'image/jpeg', size: 20480, download_url: 'https://resend.example/att_1' }]
          })
        };
      }
      if (String(url).endsWith('/emails')) {
        return { ok: true, text: async () => JSON.stringify({ id: 'sent_999' }) };
      }
      return { ok: false, status: 404, text: async () => '{}' };
    };

    // 3a. List
    const listRes = createMockRes();
    await handler({
      method: 'GET',
      url: '/api/inbound-emails?limit=25',
      query: { limit: '25' },
      headers: { authorization: 'Bearer valid_owner_session_xyz' }
    }, listRes);
    assert.strictEqual(listRes.statusCode, 200);
    assert.strictEqual(listRes.body.success, true);
    assert.strictEqual(listRes.body.data[0].from, 'customer@example.com');
    assert.strictEqual(listRes.body.data[0].subject, 'Bridal Varmala Order Question');

    // 3b. Detail + Attachments
    const detailRes = createMockRes();
    await handler({
      method: 'GET',
      url: '/api/inbound-emails?id=em_123',
      query: { id: 'em_123' },
      headers: { authorization: 'Bearer valid_owner_session_xyz' }
    }, detailRes);
    assert.strictEqual(detailRes.statusCode, 200);
    assert.strictEqual(detailRes.body.data.html, '<p>Hello studio!</p>');
    assert.strictEqual(detailRes.body.data.attachments[0].filename, 'bouquet.jpg');

    // 3c. Reply (even if generic RESEND_FROM_EMAIL points to welcome@, reply must use support@)
    const prevFrom = process.env.RESEND_FROM_EMAIL;
    process.env.RESEND_FROM_EMAIL = 'Vistāra Krafts <welcome@vistarakrafts.com>';
    const replyRes = createMockRes();
    await handler({
      method: 'POST',
      url: '/api/inbound-emails',
      headers: { authorization: 'Bearer valid_owner_session_xyz' },
      body: { to: 'customer@example.com', subject: 'Re: Bridal Varmala Order Question', text: 'We received your message!' }
    }, replyRes);
    if (prevFrom === undefined) delete process.env.RESEND_FROM_EMAIL;
    else process.env.RESEND_FROM_EMAIL = prevFrom;
    assert.strictEqual(replyRes.statusCode, 200);
    assert.strictEqual(replyRes.body.data.id, 'sent_999');
    assert.strictEqual(replyRes.body.from, 'Vistāra Krafts Support <support@vistarakrafts.com>');
    const sentCall = calls.find((c) => c.sentPayload);
    assert.ok(sentCall, 'Expected Resend /emails payload');
    assert.strictEqual(sentCall.sentPayload.from, 'Vistāra Krafts Support <support@vistarakrafts.com>');
    assert.strictEqual(sentCall.sentPayload.reply_to, 'support@vistarakrafts.com');

    // Verify server-side Resend auth header was sent only to Resend and never leaked in response
    const resendCalls = calls.filter((c) => c.url.startsWith('https://api.resend.com'));
    assert.strictEqual(resendCalls.length, 4);
    assert.ok(resendCalls.every((c) => c.auth === 'Bearer re_test_secret_never_exposed'));
    assert.ok(!JSON.stringify(listRes.body).includes('re_test_secret_never_exposed'));
    assert.ok(!JSON.stringify(detailRes.body).includes('re_test_secret_never_exposed'));

    if (prevKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
    global.fetch = prevFetch;
  });

  await t.test('4. UI & Navigation Wiring: Inbox page, Router, Sidebar, MobileBottomNav, Header, and Sandboxed HTML', () => {
    const routerTsx = fs.readFileSync(path.join(__dirname, 'src/context/RouterContext.tsx'), 'utf8');
    const sidebarTsx = fs.readFileSync(path.join(__dirname, 'src/components/layout/Sidebar.tsx'), 'utf8');
    const mobileNavTsx = fs.readFileSync(path.join(__dirname, 'src/components/layout/MobileBottomNav.tsx'), 'utf8');
    const inboxTsx = fs.readFileSync(path.join(__dirname, 'src/pages/Inbox.tsx'), 'utf8');
    const serviceTs = fs.readFileSync(path.join(__dirname, 'src/services/inboundEmailService.ts'), 'utf8');

    assert.ok(routerTsx.includes("'inbox'"));
    assert.ok(sidebarTsx.includes("id: 'inbox'"));
    assert.ok(mobileNavTsx.includes("id: 'inbox'"));
    assert.ok(inboxTsx.includes('sandbox=""'), 'Inbound HTML must render inside sandboxed iframe');
    assert.ok(inboxTsx.includes('isListLoading') && inboxTsx.includes('listError') && inboxTsx.includes('EmptyState'));
    assert.ok(!serviceTs.includes('RESEND_API_KEY'), 'Frontend must NEVER reference RESEND_API_KEY');
  });
});
