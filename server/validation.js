import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { interests, timelines, utmFields } from '../js/webinar-options.js';

export function normalizePhone(input) {
  if (typeof input !== 'string' || !/^\+?[\d(). -]{7,32}$/.test(input.trim())) return null;
  let digits = input.trim().replace(/[(). -]/g, '');
  if (digits.startsWith('62')) digits = '+' + digits;
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);
  if (!digits.startsWith('+') && !digits.startsWith('0')) return null;
  const number = parsePhoneNumberFromString(digits, { defaultCountry: 'ID', extract: false });
  return number?.isValid() ? number.number : null;
}

function clean(value, max) {
  return typeof value === 'string' ? value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max) : '';
}

function safeOrigin(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.origin : '';
  } catch {
    return '';
  }
}

export function validate(body, config) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      body.webinar_id !== config.webinarId || body.consent_version !== config.consentVersion ||
      body.webinar_consent !== true || body.marketing_consent !== false || (body.website ?? '') !== '') return null;
  const fields = {};
  for (const key of ['full_name', 'domicile', 'occupation']) {
    const raw = body[key] ?? '';
    if (typeof raw !== 'string' || raw.trim().length > 100) return null;
    fields[key] = clean(raw, 100).trim();
    if (key !== 'occupation' && fields[key].length < 2) return null;
  }
  fields.whatsapp = normalizePhone(body.whatsapp);
  if (!fields.whatsapp || typeof body.primary_interest !== 'string' ||
      !Object.hasOwn(interests, body.primary_interest)) return null;
  const timeline = body.hijrah_timeline ?? '';
  if (typeof timeline !== 'string' || (timeline && !Object.hasOwn(timelines, timeline))) return null;
  const attribution = body.attribution ?? {};
  const referrer = safeOrigin(attribution.referrer);
  return {
    ...fields,
    interest: body.primary_interest,
    timeline,
    utm: utmFields.map((key, index) => clean(attribution[key], 100).replace(/[^a-zA-Z0-9._ -]/g, '') ||
      (index === 0 ? (referrer ? 'referral' : 'direct') : '')),
    referrer,
  };
}

export function inviteUrl(input) {
  try {
    const url = new URL(input);
    if (url.origin === 'https://chat.whatsapp.com' && !url.username && !url.password &&
        /^\/[A-Za-z0-9]{20,32}$/.test(url.pathname) && !url.search && !url.hash) return url.href;
  } catch {}
  return null;
}

export function spreadsheetText(value) {
  return typeof value === 'string' && /^\s*[=+@\-]/.test(value) ? '\u2019' + value : value;
}
