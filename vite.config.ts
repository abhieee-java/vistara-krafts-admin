import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import inboundEmailsHandler from './api/inbound-emails.js';

function adminApiDevPlugin(mode) {
  const env = loadEnv(mode, process.cwd(), '');
  // Populate server-only env vars on Node process without exposing them to client bundle
  for (const key of ['RESEND_API_KEY', 'RESEND_SUPPORT_FROM_EMAIL', 'RESEND_FROM_EMAIL', 'SUPABASE_URL', 'SUPABASE_ANON_KEY']) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key];
    }
  }

  return {
    name: 'vistara-admin-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        if (cleanUrl !== '/api/inbound-emails') {
          return next();
        }

        let rawBody = '';
        req.on('data', (chunk) => {
          rawBody += chunk;
        });
        req.on('end', async () => {
          try {
            req.body = rawBody ? JSON.parse(rawBody) : {};
          } catch (_e) {
            req.body = {};
          }

          const parsedUrl = new URL(req.url || '/api/inbound-emails', 'http://localhost:3001');
          req.query = Object.fromEntries(parsedUrl.searchParams.entries());

          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (data) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data));
          };

          try {
            await inboundEmailsHandler(req, res);
          } catch (err) {
            res.status(500).json({ success: false, error: err?.message || 'Internal Server Error' });
          }
        });
      });
    }
  };
}

export default defineConfig(({ mode }) => ({
  base: '/',
  plugins: [react(), adminApiDevPlugin(mode)],
  envPrefix: ['VITE_', 'SUPABASE_', 'CLOUDINARY_', 'RAZORPAY_'],
  server: {
    port: 3001,
    host: true
  }
}));
