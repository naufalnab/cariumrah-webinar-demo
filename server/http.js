import { sheetsAuthConfigured } from './sheets-auth.js';
import { inviteUrl, validate } from './validation.js';
import { allowAttempt, reconcile, registerLead, requestRedirect } from './storage.js';

const messages = {
  INVALID: 'Periksa kembali data pendaftaran Anda.',
  CLOSED: 'Pendaftaran webinar sedang ditutup.',
  RATE: 'Terlalu banyak percobaan. Silakan coba lagi beberapa menit lagi.',
  UNAVAILABLE: 'Layanan sedang mengalami gangguan. Silakan coba lagi.',
  EXPIRED: 'Tautan sudah kedaluwarsa. Silakan kirim ulang pendaftaran dari halaman webinar.',
};

export function config(env = process.env) {
  const previewHost = env.VERCEL_ENV === 'preview' && env.WEBINAR_PREVIEW_SAME_ORIGIN === 'true' &&
    /^[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL ?? '') ? env.VERCEL_URL : null;
  const origins = previewHost ? ['https://' + previewHost] :
    (env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  const landingPage = previewHost ? 'https://' + previewHost + '/' : env.PUBLIC_LANDING_PAGE_URL ?? '';
  const destination = inviteUrl(env.WHATSAPP_WEBINAR_GROUP_URL);
  const enabled = env.REGISTRATION_ENABLED === 'true' && destination && origins.length &&
    /^https:\/\//.test(landingPage) && (env.REGISTRATION_HASH_SECRET?.length ?? 0) >= 32 &&
    [env.DATABASE_URL, env.GOOGLE_SHEETS_SPREADSHEET_ID].every(Boolean) &&
    sheetsAuthConfigured(env);
  return { enabled: Boolean(enabled), origins, landingPage, destination, previewHost,
    webinarId: env.WEBINAR_ID ?? 'CU-WBN-001', consentVersion: env.CONSENT_VERSION ?? '1.0' };
}

function json(response, status, data) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(data));
}

function fail(response, status, code) {
  json(response, status, { success: false, code, message: messages[code] });
}

async function readBody(request) {
  const limit = 4096;
  if (Number(request.headers['content-length']) > limit) return null;
  if (request.body !== undefined) {
    const body = typeof request.body === 'string' ? request.body : JSON.stringify(request.body);
    return Buffer.byteLength(body) <= limit ? JSON.parse(body) : null;
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > limit) return null;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function handler(route, dependencies = {}) {
  const operations = { allowAttempt, registerLead, requestRedirect, recover: () => reconcile(undefined, { limit: 1 }),
    ...dependencies };
  return async (request, response) => {
    const settings = operations.settings ?? config();
    const origin = request.headers.origin;
    const allowed = settings.origins.includes(origin);
    const method = route === 'register' ? 'POST' : 'GET';
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Vary', 'Origin');
    if (allowed) response.setHeader('Access-Control-Allow-Origin', origin);
    if (request.method === 'OPTIONS' && allowed && route === 'register') {
      response.setHeader('Access-Control-Allow-Methods', method);
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');
      response.statusCode = 204;
      return response.end();
    }
    if (request.method !== method) {
      response.setHeader('Allow', method);
      return fail(response, 405, 'INVALID');
    }
    if (route === 'health') return json(response, 200, { service: 'webinar-funnel' });
    if (route === 'registration-status') {
      const sameOriginPreview = !origin && settings.previewHost &&
        request.headers.host === settings.previewHost &&
        request.headers['sec-fetch-site'] === 'same-origin';
      if (!allowed && !sameOriginPreview) return fail(response, 403, 'CLOSED');
      return json(response, 200, { enabled: settings.enabled, webinar_id: settings.webinarId,
        consent_version: settings.consentVersion });
    }
    if (!settings.enabled || (route === 'register' && !allowed)) return fail(response, 403, 'CLOSED');
    try {
      if (route === 'whatsapp-redirect') {
        const token = new URL(request.url, 'https://localhost').searchParams.get('t');
        if (!/^[A-Za-z0-9_-]{43}$/.test(token ?? '') || !await operations.requestRedirect(token)) {
          return fail(response, 410, 'EXPIRED');
        }
        response.statusCode = 303;
        response.setHeader('Location', settings.destination);
        return response.end();
      }
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '') ||
          !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(request.headers['idempotency-key'] ?? '')) {
        return fail(response, 400, 'INVALID');
      }
      if (!await operations.allowAttempt(request.headers['x-vercel-forwarded-for'] ??
          request.socket?.remoteAddress ?? 'unknown')) {
        response.setHeader('Retry-After', '600');
        return fail(response, 429, 'RATE');
      }
      let body;
      try { body = await readBody(request); } catch { return fail(response, 400, 'INVALID'); }
      const data = validate(body, settings);
      if (!data) return fail(response, 400, 'INVALID');
      const token = await operations.registerLead(data, settings);
      // Sheets just answered, so retry one older CRM write. Never fails this registration.
      try { await operations.recover(); } catch {}
      return json(response, 200, { success: true, registration_status: 'REGISTERED',
        redirect_url: '/api/whatsapp-redirect?t=' + token });
    } catch {
      return fail(response, 503, 'UNAVAILABLE');
    }
  };
}
