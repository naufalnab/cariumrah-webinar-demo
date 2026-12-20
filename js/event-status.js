import { eventStart, eventEnded } from './event-config.js';

const jakartaDay = (time) => new Date(time + 7 * 3600000).toISOString().slice(0, 10);

// Pure so the schedule behaviour can be tested at any instant.
export function eventState(now, ended = eventEnded, start = Date.parse(eventStart)) {
  const left = Math.max(0, start - now);
  const seconds = Math.floor(left / 1000);
  const parts = { days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
  if (ended) return { phase: 'ended', parts, message: 'Webinar telah selesai.' };
  if (left === 0) {
    return { phase: 'started', parts, message: jakartaDay(now) === jakartaDay(start)
      ? 'Webinar dijadwalkan sudah dimulai pukul 20.00 WIB.'
      : 'Waktu mulai yang dijadwalkan sudah lewat.' };
  }
  if (jakartaDay(now) === jakartaDay(start)) {
    return { phase: 'today', parts, message: 'Webinar dijadwalkan hari ini pukul 20.00 WIB.' };
  }
  return { phase: 'upcoming', parts, message: '' };
}

export function initEventStatus() {
  const countdown = document.querySelector('[data-countdown]');
  const status = document.querySelector('[data-event-status]');
  if (!countdown || !status) return;
  let timer;
  const render = () => {
    const state = eventState(Date.now());
    const counting = state.phase === 'upcoming' || state.phase === 'today';
    countdown.hidden = !counting;
    for (const [unit, value] of Object.entries(state.parts)) {
      countdown.querySelector(`[data-unit="${unit}"]`).textContent = String(value).padStart(2, '0');
    }
    // Only write on change so screen readers are not re-announced every second.
    if (status.textContent !== state.message) status.textContent = state.message;
    if (!counting) clearInterval(timer);
  };
  timer = setInterval(render, 1000);
  render();
}
