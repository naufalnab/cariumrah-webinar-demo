import { apiOrigin } from './funnel-config.js';
import { registrationClosed } from './event-config.js';
import { interests, timelines, utmFields } from './webinar-options.js';

const section = document.querySelector('#registration-live');

function event(name) {
  window.dispatchEvent(new CustomEvent('webinar:analytics', { detail: { name, id: crypto.randomUUID() } }));
}

function attribution() {
  try {
    const saved = sessionStorage.getItem('webinar-attribution');
    if (saved) return JSON.parse(saved);
  } catch {}
  const params = new URLSearchParams(location.search);
  const data = Object.fromEntries(utmFields.map((key) => [key, (params.get(key) ?? '').slice(0, 100)]));
  try { data.referrer = new URL(document.referrer).origin; } catch {}
  try { sessionStorage.setItem('webinar-attribution', JSON.stringify(data)); } catch {}
  return data;
}

const stateMessages = {
  not_open: 'Pendaftaran belum dibuka. Informasi pendaftaran segera hadir.',
  unavailable: 'Pendaftaran sedang tidak dapat diakses. Silakan coba lagi beberapa saat lagi.',
  closed: 'Pendaftaran sudah ditutup.',
};

// With a configured backend that is not accepting registrations, never offer the demo form instead.
function showState(state) {
  document.querySelectorAll('[data-registration-state]').forEach((node) => { node.textContent = stateMessages[state]; });
  if (!apiOrigin) return;
  const demo = document.querySelector('#daftar .form-card');
  if (demo) demo.hidden = true;
}

export async function initRegistration() {
  if (registrationClosed) return showState('closed');
  if (!apiOrigin || !section) return;
  const source = attribution();
  event('landing_page_view');
  let settings;
  try {
    const response = await fetch(apiOrigin + '/api/registration-status', { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return showState('unavailable');
    settings = await response.json();
    if (!settings.enabled) return showState('not_open');
  } catch {
    return showState('unavailable');
  }

  const form = section.querySelector('form');
  const button = form.querySelector('button');
  const status = section.querySelector('[role="status"]');
  const success = section.querySelector('.form-result');
  const fallback = success.querySelector('a');
  for (const [name, options] of Object.entries({ primary_interest: interests, hijrah_timeline: timelines })) {
    for (const [value, label] of Object.entries(options)) form.elements[name].add(new Option(label, value));
  }

  const heading = section.querySelector('h2');
  document.querySelectorAll('a[href="#daftar"]').forEach((link) => {
    link.href = '#registration-live';
    link.textContent = 'Daftar Webinar';
    link.addEventListener('click', () => {
      event('registration_cta_clicked');
      requestAnimationFrame(() => heading.focus({ preventScroll: true }));
    });
  });
  const prototypeBar = document.querySelector('.prototype-bar');
  if (prototypeBar) prototypeBar.hidden = true;
  const privacyAnswer = document.querySelector('#registration-privacy-answer');
  if (privacyAnswer) {
    privacyAnswer.textContent = 'Ya. Cari Umrah menyimpan data yang Anda kirim untuk administrasi dan komunikasi webinar.';
  }
  document.querySelector('#daftar').hidden = true;
  section.hidden = false;
  const view = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) {
      event('registration_form_viewed');
      view.disconnect();
    }
  });
  view.observe(form);
  form.addEventListener('input', () => event('registration_form_started'), { once: true });
  form.addEventListener('invalid', () => event('registration_validation_failed'), true);
  if (location.hash === '#daftar') section.scrollIntoView();

  const key = crypto.randomUUID();
  form.addEventListener('submit', async (submit) => {
    submit.preventDefault();
    if (button.disabled) return;
    const fields = Object.fromEntries(new FormData(form));
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    status.textContent = 'Menyimpan pendaftaran…';
    event('registration_submit_attempt');
    try {
      const response = await fetch(apiOrigin + '/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({ ...fields, webinar_id: settings.webinar_id, consent_version: settings.consent_version,
          webinar_consent: fields.webinar_consent === 'on', marketing_consent: false, attribution: source }),
      });
      const result = await response.json();
      if (!response.ok || result.registration_status !== 'REGISTERED' ||
          !/^\/api\/whatsapp-redirect\?t=[A-Za-z0-9_-]{43}$/.test(result.redirect_url ?? '')) {
        throw new Error(result.message || 'Pendaftaran belum dapat dikonfirmasi. Silakan coba lagi.');
      }
  const analyticsKey = 'webinar-confirmed:' + settings.webinar_id;
      try {
        if (!sessionStorage.getItem(analyticsKey)) {
          sessionStorage.setItem(analyticsKey, '1');
          event('registration_succeeded');
        }
      } catch {
        event('registration_succeeded');
      }
      form.reset();
      form.hidden = true;
      status.textContent = '';
      fallback.href = apiOrigin + result.redirect_url;
      success.hidden = false;
      success.focus();
      const redirect = setTimeout(() => {
        event('whatsapp_redirect_requested');
        location.assign(fallback.href);
      }, 1400);
      fallback.addEventListener('click', () => {
        clearTimeout(redirect);
        event('whatsapp_redirect_requested');
      }, { once: true });
    } catch (error) {
      event('registration_failed');
      status.textContent = error.name === 'TimeoutError' || error instanceof TypeError
        ? 'Koneksi terputus. Periksa koneksi Anda dan coba lagi.' : error.message;
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
}
